"""
python manage.py copy_database --to "mongodb+srv://user:pass@cluster.mongodb.net" [--to-db creatrix]

Copies the whole CREATRIX database (every collection, document and index,
including users and Django's migration records) from the database in
settings/.env to another MongoDB, e.g. a new MongoDB Atlas cluster.

ObjectIds are copied unchanged, so all links between records stay intact.
Refuses to write into a target that already has collections, unless --force.
"""

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from pymongo import MongoClient

BATCH = 500


class Command(BaseCommand):
    help = "Copy every collection and index to another MongoDB (e.g. Atlas)."

    def add_arguments(self, parser):
        parser.add_argument("--to", required=True, help="Target MongoDB connection string")
        parser.add_argument("--to-db", default=None, help="Target database name (default: same as source)")
        parser.add_argument("--force", action="store_true", help="Drop target collections that already exist")

    def handle(self, *args, **opts):
        source_cfg = settings.DATABASES["default"]
        source = MongoClient(source_cfg["HOST"])[source_cfg["NAME"]]
        target_db_name = opts["to_db"] or source_cfg["NAME"]
        try:
            target_client = MongoClient(opts["to"], serverSelectionTimeoutMS=15000)
            target_client.admin.command("ping")
        except Exception as exc:  # noqa: BLE001  (show any connection problem plainly)
            raise CommandError(f"Can't connect to the target MongoDB: {exc}") from None
        target = target_client[target_db_name]

        names = sorted(n for n in source.list_collection_names() if not n.startswith("system."))
        existing = set(target.list_collection_names())
        clash = existing & set(names)
        if clash and not opts["force"]:
            raise CommandError(
                f"Target database '{target_db_name}' already has {len(clash)} of these collections "
                f"(e.g. {sorted(clash)[:3]}). Use an empty database, or --force to replace them."
            )

        self.stdout.write(f"Copying {len(names)} collections to database '{target_db_name}'...")
        for name in names:
            if name in existing:
                target.drop_collection(name)
            src, dst = source[name], target[name]
            target.create_collection(name)

            # Indexes first (unique constraints, text index, etc.)
            for index_name, info in src.index_information().items():
                if index_name == "_id_":
                    continue
                keys = info.pop("key")
                info.pop("v", None)
                info.pop("ns", None)
                dst.create_index(keys, name=index_name, **info)

            count, batch = 0, []
            for doc in src.find():
                batch.append(doc)
                if len(batch) >= BATCH:
                    dst.insert_many(batch, ordered=False)
                    count += len(batch)
                    batch = []
            if batch:
                dst.insert_many(batch, ordered=False)
                count += len(batch)

            if dst.count_documents({}) != src.count_documents({}):
                raise CommandError(f"Count mismatch in '{name}' after copying.")
            self.stdout.write(f"  {name}: {count} documents")

        self.stdout.write(self.style.SUCCESS("Done. Every collection copied and verified."))

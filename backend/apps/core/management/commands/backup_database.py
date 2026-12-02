"""
python manage.py backup_database                       # -> ../backups/<timestamp>/
python manage.py backup_database --restore ../backups/<timestamp> --to "<mongodb uri>"

Backup: writes every collection (documents as MongoDB Extended JSON, so
ObjectIds and dates survive exactly) plus its index definitions.
Restore: loads a backup folder into an empty database (Atlas or local).
"""

import json
from pathlib import Path

from bson import json_util
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone
from pymongo import MongoClient

BACKUP_ROOT = Path(settings.BASE_DIR).parent / "backups"


class Command(BaseCommand):
    help = "Back up the database to JSON files, or restore a backup into another MongoDB."

    def add_arguments(self, parser):
        parser.add_argument("--restore", help="Backup folder to restore from")
        parser.add_argument("--to", help="Target MongoDB URI for --restore (default: the configured one)")
        parser.add_argument("--to-db", help="Target database name (default: the configured one)")

    def handle(self, *args, **opts):
        if opts["restore"]:
            return self.restore(Path(opts["restore"]), opts["to"], opts["to_db"])
        return self.backup()

    def backup(self):
        cfg = settings.DATABASES["default"]
        db = MongoClient(cfg["HOST"])[cfg["NAME"]]
        folder = BACKUP_ROOT / timezone.now().strftime("%Y%m%d-%H%M%S")
        folder.mkdir(parents=True)
        manifest = {}
        for name in sorted(n for n in db.list_collection_names() if not n.startswith("system.")):
            docs = list(db[name].find())
            (folder / f"{name}.json").write_text(json_util.dumps(docs), encoding="utf-8")
            indexes = {k: v for k, v in db[name].index_information().items() if k != "_id_"}
            manifest[name] = {"count": len(docs), "indexes": json.loads(json_util.dumps(indexes))}
            self.stdout.write(f"  {name}: {len(docs)}")
        (folder / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")
        self.stdout.write(self.style.SUCCESS(f"Backup written to {folder}"))

    def restore(self, folder, uri, db_name):
        cfg = settings.DATABASES["default"]
        if not (folder / "manifest.json").exists():
            raise CommandError(f"{folder} is not a backup folder (no manifest.json).")
        manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        db = MongoClient(uri or cfg["HOST"], serverSelectionTimeoutMS=15000)[db_name or cfg["NAME"]]
        clash = set(db.list_collection_names()) & set(manifest)
        if clash:
            raise CommandError(f"Target already has collections {sorted(clash)[:3]}...; restore into an empty database.")
        for name, meta in manifest.items():
            db.create_collection(name)
            for index_name, info in json_util.loads(json.dumps(meta["indexes"])).items():
                keys = info.pop("key")
                info.pop("v", None)
                info.pop("ns", None)
                db[name].create_index(keys, name=index_name, **info)
            docs = json_util.loads((folder / f"{name}.json").read_text(encoding="utf-8"))
            if docs:
                db[name].insert_many(docs, ordered=False)
            if db[name].count_documents({}) != meta["count"]:
                raise CommandError(f"Count mismatch restoring '{name}'.")
            self.stdout.write(f"  {name}: {meta['count']}")
        self.stdout.write(self.style.SUCCESS("Restore complete and verified."))

"""
python manage.py import_lynklead imports/lynklead-export.csv \
    --workspace "Mark" --owner admin@gmail.com

Imports a LynkLead influencer export into a CREATRIX workspace. The workspace
is created (with --owner as its owner) if it doesn't exist. Safe to re-run:
creators are matched on handle and updated in place.
"""

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import User, Workspace, WorkspaceMember
from apps.influencers.lynklead import import_file


class Command(BaseCommand):
    help = "Import a LynkLead influencer CSV export into a workspace."

    def add_arguments(self, parser):
        parser.add_argument("csv_path")
        parser.add_argument("--workspace", required=True, help="Workspace name (created if missing)")
        parser.add_argument("--owner", required=True, help="Email of the CREATRIX user who owns / joins it")

    def handle(self, *args, csv_path, workspace, owner, **options):
        user = User.objects.filter(email=owner.lower()).first()
        if user is None:
            raise CommandError(f"No CREATRIX user with email {owner}. Register first.")

        ws = Workspace.objects.filter(name=workspace, members__user=user).first()
        if ws is None:
            ws = Workspace.objects.create(name=workspace, slug=Workspace.unique_slug(workspace), owner=user)
            WorkspaceMember.objects.create(workspace=ws, user=user, role=WorkspaceMember.ROLE_OWNER)
            self.stdout.write(f"Created workspace '{ws.name}' owned by {user.email}")

        try:
            with open(csv_path, encoding="utf-8-sig", newline="") as fh:
                result = import_file(ws, fh)
        except (OSError, ValueError) as exc:
            raise CommandError(str(exc)) from None

        self.stdout.write(self.style.SUCCESS(
            f"'{ws.name}': {result['created']} created, {result['updated']} updated, {len(result['errors'])} errors"
        ))
        for err in result["errors"][:20]:
            self.stdout.write(self.style.WARNING(f"  row {err['row']}: {err['error']}"))

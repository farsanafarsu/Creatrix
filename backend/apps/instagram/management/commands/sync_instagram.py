"""
python manage.py sync_instagram                 # every connected workspace
python manage.py sync_instagram --workspace demo-agency

Schedule it daily with cron (Linux/macOS):
    0 3 * * *  cd /path/to/backend && .venv/bin/python manage.py sync_instagram --trigger scheduled
or Windows Task Scheduler, or keep `python manage.py run_scheduler` running.
"""

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Workspace
from apps.instagram.models import SyncLog
from apps.instagram.sync import NotConnected, SyncAlreadyRunning, create_log, run_sync, sync_all_workspaces


class Command(BaseCommand):
    help = "Sync Instagram metrics for influencers (all connected workspaces by default)."

    def add_arguments(self, parser):
        parser.add_argument("--workspace", help="Workspace slug to sync (default: all connected)")
        parser.add_argument(
            "--trigger", choices=[SyncLog.Trigger.COMMAND, SyncLog.Trigger.SCHEDULED], default=SyncLog.Trigger.COMMAND
        )

    def handle(self, *args, **options):
        trigger = options["trigger"]
        if not options["workspace"]:
            self.stdout.write("Syncing all connected workspaces...")
            logs = sync_all_workspaces(trigger=trigger, stdout=self.stdout)
            self.stdout.write(self.style.SUCCESS(f"Done. {len(logs)} workspace(s) synced."))
            return

        workspace = Workspace.objects.filter(slug=options["workspace"]).first()
        if workspace is None:
            raise CommandError(f"No workspace with slug '{options['workspace']}'.")
        try:
            log = run_sync(create_log(workspace, trigger))
        except (NotConnected, SyncAlreadyRunning) as exc:
            raise CommandError(str(exc)) from None
        style = self.style.SUCCESS if log.status == "success" else self.style.WARNING
        self.stdout.write(style(f"{workspace}: {log.status} - {log.message}"))

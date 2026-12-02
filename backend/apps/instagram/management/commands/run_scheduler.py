"""
python manage.py run_scheduler

A tiny long-running scheduler that syncs every connected workspace once a day
at SYNC_DAILY_HOUR (UTC, default 3). Use this when you don't want to set up
cron / Task Scheduler. Keep it running next to the web server.

Why not Celery? Celery needs a Redis/RabbitMQ broker and no longer supports
Windows officially; for one daily job and a "Sync latest" button, a thread
plus this loop (or cron) is simpler and has no extra services.
"""

import os
import time
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.instagram.models import SyncLog
from apps.instagram.sync import sync_all_workspaces


def next_run(now, hour):
    run = now.replace(hour=hour, minute=0, second=0, microsecond=0)
    return run if run > now else run + timedelta(days=1)


class Command(BaseCommand):
    help = "Run the daily Instagram sync on a schedule (blocking)."

    def add_arguments(self, parser):
        parser.add_argument("--hour", type=int, default=int(os.getenv("SYNC_DAILY_HOUR", "3")))
        parser.add_argument("--now", action="store_true", help="Run once immediately, then follow the schedule")

    def handle(self, *args, **options):
        hour = options["hour"]
        if options["now"]:
            sync_all_workspaces(trigger=SyncLog.Trigger.SCHEDULED, stdout=self.stdout)
        while True:
            target = next_run(timezone.now(), hour)
            self.stdout.write(f"Next daily sync at {target:%Y-%m-%d %H:%M} UTC")
            time.sleep(max(1, (target - timezone.now()).total_seconds()))
            self.stdout.write("Running daily sync...")
            sync_all_workspaces(trigger=SyncLog.Trigger.SCHEDULED, stdout=self.stdout)

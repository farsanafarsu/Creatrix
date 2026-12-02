"""
Sync runner. Used by:
  * the "Sync latest" button  -> start_background_sync() (background thread)
  * the daily schedule        -> `manage.py run_scheduler` / cron + `sync_instagram`
  * the management command    -> `manage.py sync_instagram`

Each run writes a SyncLog and updates sync_status / needs_attention on every
influencer it touches.
"""

import logging
import threading
from datetime import timedelta

from django.db import close_old_connections
from django.utils import timezone

from apps.influencers.models import Influencer, SyncStatus

from .instagram_service import AuthError, InstagramError, ProfileNotFound, RateLimited, get_client, resolve_mode
from .models import InstagramConnection, SyncLog

logger = logging.getLogger("creatrix.instagram")

# A "running" log older than this is treated as dead (e.g. server restarted).
STALE_AFTER = timedelta(minutes=30)

# Influencer.source values that hold real data (demo-mode sync skips them).
REAL_DATA_SOURCES = ("csv", "lynklead")


class SyncAlreadyRunning(Exception):
    pass


class NotConnected(Exception):
    pass


def apply_profile(influencer, data):
    """Copy fetched metrics onto the influencer (save() recomputes tier etc.)."""
    influencer.name = influencer.name or data.name
    influencer.bio = data.bio
    influencer.profile_pic_url = data.profile_pic_url or influencer.profile_pic_url
    influencer.followers = data.followers
    influencer.following = data.following
    influencer.posts_count = data.posts_count
    influencer.avg_likes = data.avg_likes
    influencer.avg_comments = data.avg_comments
    influencer.avg_reel_views = data.avg_reel_views
    influencer.recent_posts = data.recent_posts
    influencer.sync_status = SyncStatus.SUCCESS
    influencer.sync_error = ""
    influencer.last_synced_at = timezone.now()


def running_log(workspace):
    return SyncLog.objects.filter(
        workspace=workspace, status=SyncLog.Status.RUNNING, started_at__gte=timezone.now() - STALE_AFTER
    ).first()


def create_log(workspace, trigger):
    connection = InstagramConnection.objects.filter(workspace=workspace).first()
    if connection is None:
        raise NotConnected("Connect an Instagram account first.")
    if running_log(workspace):
        raise SyncAlreadyRunning("A sync is already running for this workspace.")
    return SyncLog.objects.create(workspace=workspace, trigger=trigger, mode=resolve_mode(connection))


def run_sync(log, influencer_ids=None):
    """Sync every Instagram influencer in the log's workspace. Blocking."""
    workspace = log.workspace
    connection = InstagramConnection.objects.filter(workspace=workspace).first()
    queryset = Influencer.objects.filter(workspace=workspace, platform="instagram").order_by("last_synced_at")
    if influencer_ids:
        queryset = queryset.filter(pk__in=influencer_ids)

    # Demo mode generates fake numbers: never let it overwrite real imported data.
    protected = 0
    if log.mode == "mock":
        protected = queryset.filter(source__in=REAL_DATA_SOURCES).count()
        queryset = queryset.exclude(source__in=REAL_DATA_SOURCES)

    influencers = list(queryset)
    log.total = len(influencers)
    log.save(update_fields=["total"])
    errors = []
    stop_reason = ""

    try:
        client = get_client(connection) if connection else None
        if client is None:
            raise AuthError("Instagram is not connected.")

        for index, inf in enumerate(influencers):
            try:
                apply_profile(inf, client.fetch_profile(inf.handle, current=inf))
                log.succeeded += 1
            except ProfileNotFound as exc:
                inf.sync_status, inf.sync_error = SyncStatus.NOT_FOUND, str(exc)[:300]
                errors.append({"handle": inf.handle, "error": str(exc)})
                log.failed += 1
            except (RateLimited, AuthError):
                raise  # stop the whole run; handled below
            except InstagramError as exc:
                inf.sync_status, inf.sync_error = SyncStatus.FAILED, str(exc)[:300]
                errors.append({"handle": inf.handle, "error": str(exc)})
                log.failed += 1
            inf.save()

            if index % 10 == 9:  # progress for the UI
                log.save(update_fields=["succeeded", "failed"])
    except (RateLimited, AuthError) as exc:
        stop_reason = str(exc)
        logger.warning("Sync stopped for %s: %s", workspace, exc)
    except Exception as exc:  # never leave a log stuck on "running"
        logger.exception("Sync crashed for %s", workspace)
        stop_reason = f"Unexpected error: {exc.__class__.__name__}"

    log.errors = errors[:200]
    log.finished_at = timezone.now()
    processed = log.succeeded + log.failed
    if stop_reason and log.succeeded == 0:
        log.status = SyncLog.Status.FAILED
    elif stop_reason or log.failed:
        log.status = SyncLog.Status.PARTIAL
    else:
        log.status = SyncLog.Status.SUCCESS
    log.message = stop_reason or f"Synced {log.succeeded} of {log.total} profiles."
    if stop_reason and processed < log.total:
        log.message += f" {log.total - processed} profiles were not processed."
    if protected:
        log.message += f" {protected} imported profiles skipped (demo mode never overwrites real data; connect a live token to sync them)."
        log.message = log.message[:300]
    log.save()

    if connection and log.succeeded:
        connection.last_synced_at = log.finished_at
        connection.save(update_fields=["last_synced_at"])
    return log


def _thread_target(log_id, influencer_ids):
    close_old_connections()
    try:
        run_sync(SyncLog.objects.select_related("workspace").get(pk=log_id), influencer_ids)
    finally:
        close_old_connections()


def start_background_sync(workspace, trigger=SyncLog.Trigger.MANUAL, influencer_ids=None):
    """Create a SyncLog and run the sync in a daemon thread. Returns the log."""
    log = create_log(workspace, trigger)
    thread = threading.Thread(target=_thread_target, args=(log.pk, influencer_ids), daemon=True)
    thread.start()
    return log


def sync_all_workspaces(trigger=SyncLog.Trigger.SCHEDULED, stdout=None):
    """Blocking sync of every connected workspace (scheduler / command)."""
    results = []
    for connection in InstagramConnection.objects.select_related("workspace"):
        try:
            log = create_log(connection.workspace, trigger)
        except SyncAlreadyRunning:
            if stdout:
                stdout.write(f"  {connection.workspace}: already running, skipped")
            continue
        log = run_sync(log)
        results.append(log)
        if stdout:
            stdout.write(f"  {connection.workspace}: {log.status} - {log.message}")
    return results

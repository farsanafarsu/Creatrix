from django.db import models


class InstagramConnection(models.Model):
    """
    The Instagram Business/Creator account a workspace syncs through.
    Business Discovery lets this account read public data of other
    business/creator profiles.
    """

    workspace = models.OneToOneField(
        "accounts.Workspace", on_delete=models.CASCADE, related_name="instagram_connection"
    )
    username = models.CharField(max_length=60)
    ig_user_id = models.CharField(max_length=40, blank=True)  # Graph API IG user id
    # Long-lived token. Empty means MOCK mode. Never returned by the API.
    access_token = models.TextField(blank=True)
    connected_at = models.DateTimeField(auto_now_add=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "instagram_connections"

    def __str__(self):
        return f"@{self.username}"

    @property
    def mode(self):
        from .instagram_service import resolve_mode

        return resolve_mode(self)


class SyncLog(models.Model):
    class Trigger(models.TextChoices):
        MANUAL = "manual", "Sync latest button"
        SCHEDULED = "scheduled", "Daily schedule"
        COMMAND = "command", "Management command"

    class Status(models.TextChoices):
        RUNNING = "running", "Running"
        SUCCESS = "success", "Success"
        PARTIAL = "partial", "Partial"
        FAILED = "failed", "Failed"

    workspace = models.ForeignKey("accounts.Workspace", on_delete=models.CASCADE, related_name="sync_logs")
    trigger = models.CharField(max_length=10, choices=Trigger.choices)
    mode = models.CharField(max_length=6, default="mock")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.RUNNING)
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    total = models.PositiveIntegerField(default=0)
    succeeded = models.PositiveIntegerField(default=0)
    failed = models.PositiveIntegerField(default=0)
    message = models.CharField(max_length=300, blank=True)
    errors = models.JSONField(default=list, blank=True)  # [{"handle": "...", "error": "..."}]

    class Meta:
        db_table = "sync_logs"
        ordering = ["-started_at"]
        indexes = [models.Index(fields=["workspace", "-started_at"], name="sync_ws_started_idx")]

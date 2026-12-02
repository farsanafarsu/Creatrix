from django.db import models


class Campaign(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"
        PAUSED = "paused", "Paused"
        COMPLETED = "completed", "Completed"

    workspace = models.ForeignKey("accounts.Workspace", on_delete=models.CASCADE, related_name="campaigns")
    name = models.CharField(max_length=140)
    brand = models.CharField(max_length=140, blank=True)
    budget = models.PositiveBigIntegerField(null=True, blank=True)
    currency = models.CharField(max_length=3, default="INR")
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "campaigns"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["workspace", "-created_at"], name="camp_ws_created_idx")]

    def __str__(self):
        return self.name


class CampaignInfluencer(models.Model):
    """An influencer attached to a campaign, with their pipeline status."""

    class Status(models.TextChoices):
        SHORTLISTED = "shortlisted", "Shortlisted"
        CONTACTED = "contacted", "Contacted"
        CONFIRMED = "confirmed", "Confirmed"
        POSTED = "posted", "Posted"
        PAID = "paid", "Paid"

    workspace = models.ForeignKey("accounts.Workspace", on_delete=models.CASCADE, related_name="+")
    campaign = models.ForeignKey(Campaign, on_delete=models.CASCADE, related_name="entries")
    influencer = models.ForeignKey(
        "influencers.Influencer", on_delete=models.CASCADE, related_name="campaign_entries"
    )
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.SHORTLISTED)
    agreed_rate = models.PositiveIntegerField(null=True, blank=True)
    notes = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "campaign_influencers"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(fields=["campaign", "influencer"], name="uniq_campaign_influencer"),
        ]
        indexes = [
            models.Index(fields=["workspace", "campaign"], name="ci_ws_campaign_idx"),
        ]

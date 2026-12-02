from django.db import models
from django_mongodb_backend.fields import ArrayField

from .tiers import calculate_tier

CATEGORY_CHOICES = [
    ("fashion", "Fashion"),
    ("fitness", "Fitness"),
    ("tech", "Tech"),
    ("food", "Food"),
    ("travel", "Travel"),
    ("beauty", "Beauty"),
    ("vlogger", "Vlogger"),
    ("celebrity", "Celebrity"),
    ("artist", "Artist"),
    ("lifestyle", "Lifestyle"),
    ("creator", "Creator"),
    ("model", "Model"),
    ("actor", "Actor"),
    ("dancer", "Dancer"),
    ("anchor", "Anchor"),
    ("singer", "Singer"),
]
CATEGORY_KEYS = [c[0] for c in CATEGORY_CHOICES]

PLATFORM_CHOICES = [("instagram", "Instagram"), ("youtube", "YouTube"), ("tiktok", "TikTok")]


class SyncStatus(models.TextChoices):
    NEVER = "never", "Never synced"
    PENDING = "pending", "Pending"
    SUCCESS = "success", "Synced"
    FAILED = "failed", "Failed"
    NOT_FOUND = "not_found", "Profile not found"


class Tag(models.Model):
    """Workspace-level tag catalog (influencers store tag names in a list)."""

    workspace = models.ForeignKey("accounts.Workspace", on_delete=models.CASCADE, related_name="tags")
    name = models.CharField(max_length=40)
    color = models.CharField(max_length=9, default="#B6FF00")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "tags"
        constraints = [models.UniqueConstraint(fields=["workspace", "name"], name="uniq_tag_per_workspace")]
        ordering = ["name"]

    def __str__(self):
        return self.name

    @classmethod
    def ensure(cls, workspace, names):
        """Create any tag names that don't exist yet in the workspace catalog."""
        names = {n for n in names if n}
        if not names:
            return
        existing = set(cls.objects.filter(workspace=workspace, name__in=names).values_list("name", flat=True))
        cls.objects.bulk_create([cls(workspace=workspace, name=n) for n in names - existing])


class Influencer(models.Model):
    workspace = models.ForeignKey("accounts.Workspace", on_delete=models.CASCADE, related_name="influencers")
    platform = models.CharField(max_length=20, choices=PLATFORM_CHOICES, default="instagram")
    handle = models.CharField(max_length=60)  # stored lowercase, without "@"
    name = models.CharField(max_length=120, blank=True)
    profile_pic_url = models.URLField(max_length=500, blank=True)
    bio = models.TextField(blank=True)

    # Audience metrics
    followers = models.PositiveBigIntegerField(null=True, blank=True)
    following = models.PositiveBigIntegerField(null=True, blank=True)
    posts_count = models.PositiveIntegerField(null=True, blank=True)
    engagement_rate = models.FloatField(null=True, blank=True)  # percent, e.g. 3.42
    avg_likes = models.PositiveIntegerField(null=True, blank=True)
    avg_comments = models.PositiveIntegerField(null=True, blank=True)
    avg_reel_views = models.PositiveIntegerField(null=True, blank=True)

    # Classification
    tier = models.CharField(max_length=10, null=True, blank=True)  # auto, see tiers.py
    is_ugc = models.BooleanField(default=False)  # manual flag, independent of tier
    categories = ArrayField(models.CharField(max_length=30), default=list, blank=True)
    tags = ArrayField(models.CharField(max_length=40), default=list, blank=True)

    # Contact
    location = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)

    # Rates per deliverable (stored flat so they're easy to query)
    rate_reel = models.PositiveIntegerField(null=True, blank=True)
    rate_story = models.PositiveIntegerField(null=True, blank=True)
    rate_post = models.PositiveIntegerField(null=True, blank=True)
    rate_currency = models.CharField(max_length=3, default="INR")

    notes = models.TextField(blank=True)

    # Extra profile details (filled by imports such as LynkLead, or by hand)
    ig_name = models.CharField("name on Instagram", max_length=120, blank=True)
    gender = models.CharField(max_length=10, blank=True)
    languages = ArrayField(models.CharField(max_length=30), default=list, blank=True)
    website = models.CharField(max_length=500, blank=True)
    state = models.CharField(max_length=80, blank=True)
    country = models.CharField(max_length=80, blank=True)
    posts_per_week = models.FloatField(null=True, blank=True)
    last_post_at = models.DateTimeField(null=True, blank=True)
    top_hashtags = ArrayField(models.CharField(max_length=80), default=list, blank=True)
    mentions = ArrayField(models.CharField(max_length=60), default=list, blank=True)

    # Where the record came from: "" (added by hand), "seed", "csv", "lynklead".
    # Demo-mode sync never touches imported records (see instagram/sync.py).
    source = models.CharField(max_length=20, blank=True, default="")

    # Sync state
    last_synced_at = models.DateTimeField(null=True, blank=True)
    sync_status = models.CharField(max_length=12, choices=SyncStatus.choices, default=SyncStatus.NEVER)
    sync_error = models.CharField(max_length=300, blank=True)
    needs_attention = models.BooleanField(default=False)
    attention_reason = models.CharField(max_length=200, blank=True)
    recent_posts = models.JSONField(default=list, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "influencers"
        ordering = ["-followers"]
        constraints = [
            models.UniqueConstraint(fields=["workspace", "platform", "handle"], name="uniq_workspace_platform_handle"),
        ]
        indexes = [
            # "workspace" alone is indexed automatically as a foreign key.
            models.Index(fields=["handle"], name="inf_handle_idx"),
            models.Index(fields=["workspace", "tier"], name="inf_ws_tier_idx"),
            models.Index(fields=["workspace", "-followers"], name="inf_ws_followers_idx"),
            models.Index(fields=["workspace", "categories"], name="inf_ws_category_idx"),
            models.Index(fields=["workspace", "-last_synced_at"], name="inf_ws_synced_idx"),
            # A MongoDB text index on handle/name/location/tags is created in
            # migration 0002 (Django has no text index type).
        ]

    def __str__(self):
        return f"@{self.handle}"

    # ------------------------------------------------------------------
    # Derived fields: recalculated on every save (manual edit, import, sync)
    # ------------------------------------------------------------------
    @property
    def rates(self):
        return {
            "reel": self.rate_reel,
            "story": self.rate_story,
            "post": self.rate_post,
            "currency": self.rate_currency,
        }

    @property
    def has_prices(self):
        return any(v for v in (self.rate_reel, self.rate_story, self.rate_post))

    def compute_engagement(self):
        """Engagement rate = (avg likes + avg comments) / followers * 100."""
        if self.followers and self.avg_likes is not None:
            total = (self.avg_likes or 0) + (self.avg_comments or 0)
            self.engagement_rate = round(total / self.followers * 100, 2)

    def compute_attention(self):
        """Flag records that failed to sync or are missing key data."""
        reasons = []
        if self.sync_status == SyncStatus.FAILED:
            reasons.append("Last sync failed")
        if self.sync_status == SyncStatus.NOT_FOUND:
            reasons.append("Profile not found")
        if not self.followers:
            reasons.append("Missing followers")
        if not self.categories:
            reasons.append("Missing category")
        self.needs_attention = bool(reasons)
        self.attention_reason = ", ".join(reasons)

    def save(self, *args, **kwargs):
        self.handle = (self.handle or "").strip().lstrip("@").lower()
        self.tier = calculate_tier(self.followers)
        self.compute_engagement()
        self.compute_attention()
        update_fields = kwargs.get("update_fields")
        if update_fields is not None:
            kwargs["update_fields"] = set(update_fields) | {
                "tier",
                "engagement_rate",
                "needs_attention",
                "attention_reason",
                "updated_at",
            }
        super().save(*args, **kwargs)

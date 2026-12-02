import re

from rest_framework import serializers

from apps.core.serializers import MongoModelSerializer

from .models import CATEGORY_KEYS, Influencer, Tag

HANDLE_RE = re.compile(r"^[a-z0-9._]{1,30}$")


def normalize_handle(value):
    return (value or "").strip().lstrip("@").lower()


def normalize_tags(values):
    seen, out = set(), []
    for v in values or []:
        tag = str(v).strip().lower()[:40]
        if tag and tag not in seen:
            seen.add(tag)
            out.append(tag)
    return out


class RatesSerializer(serializers.Serializer):
    reel = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    story = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    post = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    currency = serializers.CharField(max_length=3, required=False, default="INR")


class InfluencerSerializer(MongoModelSerializer):
    """Used for list rows and create/update."""

    rates = RatesSerializer(required=False)
    categories = serializers.ListField(
        child=serializers.ChoiceField(choices=CATEGORY_KEYS), required=False, max_length=5
    )
    tags = serializers.ListField(child=serializers.CharField(max_length=40), required=False, max_length=20)
    has_prices = serializers.BooleanField(read_only=True)

    class Meta:
        model = Influencer
        fields = [
            "id", "platform", "handle", "name", "profile_pic_url",
            "followers", "following", "posts_count", "engagement_rate",
            "avg_likes", "avg_comments", "avg_reel_views",
            "tier", "is_ugc", "categories", "tags", "location", "phone", "email",
            "rates", "has_prices", "notes",
            "gender", "languages", "website", "source",
            "last_synced_at", "sync_status", "sync_error", "needs_attention", "attention_reason",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "tier", "last_synced_at", "sync_status", "sync_error",
            "needs_attention", "attention_reason", "created_at", "updated_at", "source",
        ]

    languages = serializers.ListField(child=serializers.CharField(max_length=30), required=False, max_length=10)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["rates"] = instance.rates
        return data

    def validate_handle(self, value):
        handle = normalize_handle(value)
        if not HANDLE_RE.match(handle):
            raise serializers.ValidationError("Use letters, numbers, dots and underscores (max 30).")
        return handle

    def validate_tags(self, value):
        return normalize_tags(value)

    def validate(self, attrs):
        workspace = self.context["workspace"]
        platform = attrs.get("platform", getattr(self.instance, "platform", "instagram"))
        handle = attrs.get("handle", getattr(self.instance, "handle", None))
        dupes = Influencer.objects.filter(workspace=workspace, platform=platform, handle=handle)
        if self.instance is not None:
            dupes = dupes.exclude(pk=self.instance.pk)
        if dupes.exists():
            raise serializers.ValidationError({"handle": f"@{handle} is already in this workspace."})
        return attrs

    def _apply_rates(self, instance, rates):
        if rates is None:
            return
        for key in ("reel", "story", "post"):
            if key in rates:
                setattr(instance, f"rate_{key}", rates[key])
        if rates.get("currency"):
            instance.rate_currency = rates["currency"].upper()

    def create(self, validated_data):
        rates = validated_data.pop("rates", None)
        instance = Influencer(**validated_data)
        self._apply_rates(instance, rates)
        instance.save()
        Tag.ensure(instance.workspace, instance.tags)
        return instance

    def update(self, instance, validated_data):
        rates = validated_data.pop("rates", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        self._apply_rates(instance, rates)
        instance.save()
        Tag.ensure(instance.workspace, instance.tags)
        return instance


class InfluencerDetailSerializer(InfluencerSerializer):
    """Drawer view: adds bio, recent posts and linked campaigns."""

    campaigns = serializers.SerializerMethodField()

    class Meta(InfluencerSerializer.Meta):
        fields = InfluencerSerializer.Meta.fields + [
            "bio", "recent_posts", "campaigns", "ig_name", "state", "country",
            "posts_per_week", "last_post_at", "top_hashtags", "mentions",
        ]
        read_only_fields = InfluencerSerializer.Meta.read_only_fields + [
            "ig_name", "posts_per_week", "last_post_at", "top_hashtags", "mentions",
        ]

    def get_campaigns(self, instance):
        from apps.campaigns.models import CampaignInfluencer

        entries = (
            CampaignInfluencer.objects.filter(workspace=instance.workspace, influencer=instance)
            .select_related("campaign")
            .order_by("-created_at")
        )
        return [
            {
                "entry_id": str(e.id),
                "campaign_id": str(e.campaign_id),
                "name": e.campaign.name,
                "brand": e.campaign.brand,
                "status": e.status,
                "campaign_status": e.campaign.status,
            }
            for e in entries
        ]


class TagSerializer(MongoModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "color"]

    def validate_name(self, value):
        name = normalize_tags([value])
        if not name:
            raise serializers.ValidationError("Tag name is required.")
        dupes = Tag.objects.filter(workspace=self.context["workspace"], name=name[0])
        if self.instance is not None:
            dupes = dupes.exclude(pk=self.instance.pk)
        if dupes.exists():
            raise serializers.ValidationError("This tag already exists.")
        return name[0]

    def validate_color(self, value):
        import re

        if not re.fullmatch(r"#[0-9a-fA-F]{6}", value or ""):
            raise serializers.ValidationError("Use a hex color like #B6FF00.")
        return value.upper()


class BulkActionSerializer(serializers.Serializer):
    ACTIONS = ["delete", "add_tag", "remove_tag", "add_to_campaign"]

    action = serializers.ChoiceField(choices=ACTIONS)
    ids = serializers.ListField(child=serializers.CharField(), min_length=1, max_length=500)
    tag = serializers.CharField(max_length=40, required=False)
    campaign_id = serializers.CharField(required=False)

    def validate(self, attrs):
        if attrs["action"] in ("add_tag", "remove_tag") and not attrs.get("tag", "").strip():
            raise serializers.ValidationError({"tag": "Tag is required for this action."})
        if attrs["action"] == "add_to_campaign" and not attrs.get("campaign_id"):
            raise serializers.ValidationError({"campaign_id": "Choose a campaign."})
        return attrs

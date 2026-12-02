from rest_framework import serializers

from apps.core.serializers import MongoModelSerializer

from .models import Campaign, CampaignInfluencer


class InfluencerSummarySerializer(serializers.Serializer):
    id = serializers.CharField()
    handle = serializers.CharField()
    name = serializers.CharField()
    profile_pic_url = serializers.CharField()
    followers = serializers.IntegerField(allow_null=True)
    engagement_rate = serializers.FloatField(allow_null=True)
    tier = serializers.CharField(allow_null=True)
    is_ugc = serializers.BooleanField()
    rates = serializers.DictField()


class CampaignInfluencerSerializer(MongoModelSerializer):
    influencer = InfluencerSummarySerializer(read_only=True)

    class Meta:
        model = CampaignInfluencer
        fields = ["id", "influencer", "status", "agreed_rate", "notes", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]


class CampaignSerializer(MongoModelSerializer):
    # Filled in by the view (one grouped query for the whole page).
    status_counts = serializers.SerializerMethodField()
    influencer_count = serializers.SerializerMethodField()
    committed = serializers.SerializerMethodField()

    class Meta:
        model = Campaign
        fields = [
            "id", "name", "brand", "budget", "currency", "start_date", "end_date", "status",
            "influencer_count", "status_counts", "committed", "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def _summary(self, obj):
        return self.context.get("summaries", {}).get(obj.pk, {})

    def get_status_counts(self, obj):
        return self._summary(obj).get("status_counts", {})

    def get_influencer_count(self, obj):
        return sum(self.get_status_counts(obj).values())

    def get_committed(self, obj):
        return self._summary(obj).get("committed", 0)

    def validate_name(self, value):
        value = value.strip()
        if len(value) < 2:
            raise serializers.ValidationError("Name must be at least 2 characters.")
        return value

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"end_date": "End date must be after the start date."})
        return attrs


class AttachSerializer(serializers.Serializer):
    influencer_ids = serializers.ListField(child=serializers.CharField(), min_length=1, max_length=500)
    status = serializers.ChoiceField(choices=CampaignInfluencer.Status.choices, default="shortlisted")

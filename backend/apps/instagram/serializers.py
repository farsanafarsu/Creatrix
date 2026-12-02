import re

from rest_framework import serializers

from apps.core.serializers import MongoModelSerializer

from .models import InstagramConnection, SyncLog


class ConnectionSerializer(MongoModelSerializer):
    mode = serializers.CharField(read_only=True)
    has_token = serializers.SerializerMethodField()

    class Meta:
        model = InstagramConnection
        fields = ["id", "username", "ig_user_id", "mode", "has_token", "connected_at", "last_synced_at"]

    def get_has_token(self, obj):
        return bool(obj.access_token)


class ConnectSerializer(serializers.Serializer):
    """Leave access_token empty to connect in MOCK mode."""

    username = serializers.CharField(max_length=60)
    ig_user_id = serializers.CharField(max_length=40, required=False, allow_blank=True)
    access_token = serializers.CharField(required=False, allow_blank=True, write_only=True)

    def validate_username(self, value):
        value = value.strip().lstrip("@").lower()
        if not re.fullmatch(r"[a-z0-9._]{1,30}", value):
            raise serializers.ValidationError("Enter a valid Instagram username.")
        return value

    def validate(self, attrs):
        if attrs.get("access_token") and not attrs.get("ig_user_id"):
            raise serializers.ValidationError({"ig_user_id": "IG user id is required with an access token."})
        return attrs


class SyncLogSerializer(MongoModelSerializer):
    class Meta:
        model = SyncLog
        fields = [
            "id", "trigger", "mode", "status", "started_at", "finished_at",
            "total", "succeeded", "failed", "message", "errors",
        ]

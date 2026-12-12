import json

from django.db.models import Max
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.core.serializers import is_valid_object_id
from apps.core.workspace import WorkspaceScopedMixin

from . import csv_io
from .filters import PRICED, apply_filters, has_contact_q
from .locations import location_options
from .models import CATEGORY_CHOICES, Influencer, SyncStatus, Tag
from .serializers import (
    BulkActionSerializer,
    InfluencerDetailSerializer,
    InfluencerSerializer,
    TagSerializer,
    normalize_tags,
)
from .tiers import active_tiers


class InfluencerViewSet(WorkspaceScopedMixin, viewsets.ModelViewSet):
    """
    /api/influencers/             list (filter, search, sort, paginate) + create
    /api/influencers/{id}/        retrieve (full profile) / update / delete
    /api/influencers/stats/       the 4 dashboard stat cards
    /api/influencers/meta/        categories, active tiers, locations and tags for dropdowns
    /api/influencers/bulk/        bulk actions on selected rows
    /api/influencers/export/      CSV export (same filters as list, or ?ids=)
    /api/influencers/import/preview/  CSV headers, sample rows, suggested mapping
    /api/influencers/import/      CSV import with a column mapping
    """

    model = Influencer
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action in ("list", "export"):
            queryset = apply_filters(queryset, self.request.query_params)
        return queryset

    def get_serializer_class(self):
        return InfluencerDetailSerializer if self.action == "retrieve" else InfluencerSerializer

    def get_object(self):
        if not is_valid_object_id(self.kwargs.get("pk")):
            from rest_framework.exceptions import NotFound

            raise NotFound("Influencer not found.")
        return super().get_object()

    # ------------------------------------------------------------------
    @action(detail=False, methods=["get"])
    def stats(self, request):
        qs = Influencer.objects.filter(workspace=self.workspace)
        priced = qs.filter(PRICED)
        return Response(
            {
                "total": qs.count(),
                "synced": qs.filter(sync_status=SyncStatus.SUCCESS).count(),
                "last_synced_at": qs.aggregate(m=Max("last_synced_at"))["m"],
                "need_attention": qs.filter(needs_attention=True).count(),
                "failed_sync": qs.filter(sync_status__in=[SyncStatus.FAILED, SyncStatus.NOT_FOUND]).count(),
                "with_prices": priced.count(),
                "with_contact": qs.filter(has_contact_q()).count(),
                "by_tier": {key: qs.filter(tier=key).count() for key, *_ in active_tiers()},
                "ugc": qs.filter(is_ugc=True).count(),
            }
        )

    @action(detail=False, methods=["get"])
    def meta(self, request):
        return Response(
            {
                "categories": [{"value": k, "label": v} for k, v in CATEGORY_CHOICES],
                "tiers": [
                    {"value": key, "label": label, "min": low, "max": high}
                    for key, label, low, high in active_tiers()
                ],
                "locations": location_options(Influencer.objects.filter(workspace=self.workspace)),
                "tags": TagSerializer(Tag.objects.filter(workspace=self.workspace), many=True).data,
            }
        )

    # ------------------------------------------------------------------
    @action(detail=False, methods=["post"])
    def bulk(self, request):
        serializer = BulkActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        ids = [i for i in data["ids"] if is_valid_object_id(i)]
        # Scoped: ids from another workspace simply don't match.
        qs = Influencer.objects.filter(workspace=self.workspace, pk__in=ids)
        act = data["action"]

        if act == "delete":
            count = qs.count()
            qs.delete()
            return Response({"deleted": count})

        if act in ("add_tag", "remove_tag"):
            tag = normalize_tags([data["tag"]])[0]
            changed = 0
            for inf in qs:
                if act == "add_tag" and tag not in inf.tags:
                    inf.tags = inf.tags + [tag]
                elif act == "remove_tag" and tag in inf.tags:
                    inf.tags = [t for t in inf.tags if t != tag]
                else:
                    continue
                inf.save(update_fields=["tags"])
                changed += 1
            if act == "add_tag":
                Tag.ensure(self.workspace, [tag])
            return Response({"updated": changed, "tag": tag})

        # add_to_campaign
        from apps.campaigns.services import attach_influencers

        result = attach_influencers(self.workspace, data["campaign_id"], [str(i.pk) for i in qs])
        return Response(result)

    @action(detail=False, methods=["get"])
    def export(self, request):
        return csv_io.export_response(self.get_queryset())

    @action(detail=False, methods=["post"], url_path="import/preview")
    def import_preview(self, request):
        try:
            headers, rows = csv_io.read_csv(request.FILES.get("file"))
        except csv_io.ImportFileError as exc:
            raise ValidationError({"file": [str(exc)]}) from None
        return Response(
            {
                "headers": headers,
                "sample": rows[:5],
                "row_count": len(rows),
                "suggested_mapping": csv_io.suggest_mapping(headers),
                "fields": list(csv_io.IMPORT_FIELDS.keys()),
            }
        )

    @action(detail=False, methods=["post"], url_path="import")
    def import_csv(self, request):
        try:
            mapping = json.loads(request.data.get("mapping") or "{}")
        except (TypeError, json.JSONDecodeError):
            raise ValidationError({"mapping": ["Mapping must be JSON."]}) from None
        mapping = {k: v for k, v in mapping.items() if k in csv_io.IMPORT_FIELDS and v}
        update_existing = str(request.data.get("update_existing", "true")).lower() != "false"
        try:
            _headers, rows = csv_io.read_csv(request.FILES.get("file"))
            summary = csv_io.import_rows(self.workspace, rows, mapping, update_existing)
        except csv_io.ImportFileError as exc:
            raise ValidationError({"file": [str(exc)]}) from None
        return Response(summary, status=status.HTTP_201_CREATED)


class TagViewSet(WorkspaceScopedMixin, mixins.ListModelMixin, mixins.CreateModelMixin,
                 mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """
    Workspace tag catalog. Renaming or deleting a tag also updates every
    influencer that carries it, and the list includes a usage count.
    """

    model = Tag
    serializer_class = TagSerializer
    pagination_class = None

    def get_object(self):
        if not is_valid_object_id(self.kwargs.get("pk")):
            from rest_framework.exceptions import NotFound

            raise NotFound("Tag not found.")
        return super().get_object()

    def list(self, request, *args, **kwargs):
        tags = TagSerializer(self.get_queryset(), many=True, context=self.get_serializer_context()).data
        usage = {}
        for tag_list in Influencer.objects.filter(workspace=self.workspace).values_list("tags", flat=True):
            for t in tag_list or []:
                usage[t] = usage.get(t, 0) + 1
        for t in tags:
            t["usage"] = usage.get(t["name"], 0)
        return Response(tags)

    def _retag(self, old, new=None):
        for inf in Influencer.objects.filter(workspace=self.workspace, tags__contains=[old]):
            tags = [t for t in inf.tags if t != old]
            if new and new not in tags:
                tags.append(new)
            inf.tags = tags
            inf.save(update_fields=["tags"])

    def perform_update(self, serializer):
        old = serializer.instance.name
        tag = serializer.save()
        if tag.name != old:
            self._retag(old, tag.name)

    def perform_destroy(self, instance):
        self._retag(instance.name)
        instance.delete()

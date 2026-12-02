from collections import defaultdict

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.core.serializers import is_valid_object_id
from apps.core.workspace import WorkspaceScopedMixin

from .models import Campaign, CampaignInfluencer
from .serializers import AttachSerializer, CampaignInfluencerSerializer, CampaignSerializer
from .services import attach_influencers


def build_summaries(workspace, campaign_ids):
    """Per-campaign status counts and committed spend, in one query."""
    summaries = defaultdict(lambda: {"status_counts": {}, "committed": 0})
    entries = CampaignInfluencer.objects.filter(workspace=workspace, campaign_id__in=campaign_ids).values_list(
        "campaign_id", "status", "agreed_rate"
    )
    for campaign_id, entry_status, rate in entries:
        s = summaries[campaign_id]
        s["status_counts"][entry_status] = s["status_counts"].get(entry_status, 0) + 1
        s["committed"] += rate or 0
    return summaries


class CampaignViewSet(WorkspaceScopedMixin, viewsets.ModelViewSet):
    """
    /api/campaigns/                               list + create
    /api/campaigns/{id}/                          retrieve / update / delete
    /api/campaigns/{id}/influencers/              GET entries, POST attach
    /api/campaigns/{id}/influencers/{entry_id}/   PATCH status/rate/notes, DELETE
    """

    model = Campaign
    serializer_class = CampaignSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        search = self.request.query_params.get("search")
        if search:
            from django.db.models import Q

            qs = qs.filter(Q(name__icontains=search) | Q(brand__icontains=search))
        return qs.order_by("-created_at")

    def get_object(self):
        if not is_valid_object_id(self.kwargs.get("pk")):
            raise NotFound("Campaign not found.")
        return super().get_object()

    def _context_for(self, campaigns):
        ctx = self.get_serializer_context()
        ctx["summaries"] = build_summaries(self.workspace, [c.pk for c in campaigns])
        return ctx

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        data = CampaignSerializer(page, many=True, context=self._context_for(page)).data
        return self.get_paginated_response(data)

    def retrieve(self, request, *args, **kwargs):
        campaign = self.get_object()
        return Response(CampaignSerializer(campaign, context=self._context_for([campaign])).data)

    # ------------------------------------------------------------------
    @action(detail=True, methods=["get", "post"])
    def influencers(self, request, pk=None):
        campaign = self.get_object()
        if request.method == "POST":
            serializer = AttachSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            result = attach_influencers(
                self.workspace, campaign.pk, serializer.validated_data["influencer_ids"],
                serializer.validated_data["status"],
            )
            return Response(result, status=status.HTTP_201_CREATED)

        entries = (
            CampaignInfluencer.objects.filter(workspace=self.workspace, campaign=campaign)
            .select_related("influencer")
            .order_by("created_at")
        )
        status_filter = request.query_params.get("status")
        if status_filter:
            entries = entries.filter(status=status_filter)
        return Response(CampaignInfluencerSerializer(entries, many=True).data)

    @action(detail=True, methods=["patch", "delete"], url_path=r"influencers/(?P<entry_id>[0-9a-f]{24})")
    def influencer_entry(self, request, pk=None, entry_id=None):
        campaign = self.get_object()
        entry = CampaignInfluencer.objects.filter(workspace=self.workspace, campaign=campaign, pk=entry_id).first()
        if entry is None:
            raise NotFound("This influencer is not in the campaign.")
        if request.method == "DELETE":
            entry.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        serializer = CampaignInfluencerSerializer(entry, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

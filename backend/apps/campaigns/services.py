from rest_framework.exceptions import NotFound

from apps.core.serializers import is_valid_object_id
from apps.influencers.models import Influencer

from .models import Campaign, CampaignInfluencer


def get_campaign(workspace, campaign_id):
    if not is_valid_object_id(campaign_id):
        raise NotFound("Campaign not found.")
    campaign = Campaign.objects.filter(workspace=workspace, pk=campaign_id).first()
    if campaign is None:
        raise NotFound("Campaign not found.")
    return campaign


def attach_influencers(workspace, campaign_id, influencer_ids, status=CampaignInfluencer.Status.SHORTLISTED):
    """Add influencers to a campaign. Skips ones already attached. Workspace scoped."""
    campaign = get_campaign(workspace, campaign_id)
    ids = [i for i in influencer_ids if is_valid_object_id(i)]
    influencer_pks = list(
        Influencer.objects.filter(workspace=workspace, pk__in=ids).values_list("pk", flat=True)
    )
    already = set(
        CampaignInfluencer.objects.filter(campaign=campaign, influencer_id__in=influencer_pks).values_list(
            "influencer_id", flat=True
        )
    )
    new = [
        CampaignInfluencer(workspace=workspace, campaign=campaign, influencer_id=pk, status=status)
        for pk in influencer_pks
        if pk not in already
    ]
    CampaignInfluencer.objects.bulk_create(new)
    return {"campaign_id": str(campaign.pk), "added": len(new), "already_attached": len(already)}

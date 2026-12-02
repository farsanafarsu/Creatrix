"""
Workspace report: aggregates for the Reports page.

Computed in Python over one projection query per collection. Workspaces hold
thousands of creators, not millions, so this stays fast and keeps the logic
readable (and identical on any MongoDB deployment).
"""

from collections import Counter, defaultdict
from statistics import median

from apps.campaigns.models import Campaign, CampaignInfluencer
from apps.campaigns.views import build_summaries
from apps.influencers.models import CATEGORY_CHOICES, Influencer
from apps.influencers.tiers import active_tiers
from apps.instagram.models import SyncLog


def _avg(values):
    values = [v for v in values if v is not None]
    return round(sum(values) / len(values), 2) if values else None


def build_report(workspace):
    rows = list(
        Influencer.objects.filter(workspace=workspace).values(
            "id", "handle", "name", "profile_pic_url", "followers", "engagement_rate", "tier",
            "is_ugc", "categories", "location", "phone", "email", "rate_reel", "rate_currency",
        )
    )
    total = len(rows)

    # ---- headline numbers -------------------------------------------------
    reel_rates = [r["rate_reel"] for r in rows if r["rate_reel"]]
    summary = {
        "total": total,
        "reach": sum(r["followers"] or 0 for r in rows),
        "avg_engagement": _avg(r["engagement_rate"] for r in rows),
        "median_reel_rate": int(median(reel_rates)) if reel_rates else None,
        "priced_pct": round(len(reel_rates) / total * 100) if total else 0,
        "contact_pct": round(sum(1 for r in rows if r["phone"] or r["email"]) / total * 100) if total else 0,
        "ugc": sum(1 for r in rows if r["is_ugc"]),
    }

    # ---- by tier ----------------------------------------------------------
    tiers = [(key, label) for key, label, *_ in active_tiers()] + [(None, "Untiered")]
    by_tier = []
    for key, label in tiers:
        group = [r for r in rows if r["tier"] == key]
        if key is None and not group:
            continue
        rates = [r["rate_reel"] for r in group if r["rate_reel"]]
        by_tier.append(
            {
                "tier": key or "untiered",
                "label": label,
                "count": len(group),
                "avg_engagement": _avg(r["engagement_rate"] for r in group),
                "median_reel_rate": int(median(rates)) if rates else None,
                "reach": sum(r["followers"] or 0 for r in group),
            }
        )

    # ---- by category ------------------------------------------------------
    cat_rows = defaultdict(list)
    for r in rows:
        for c in r["categories"] or []:
            cat_rows[c].append(r)
    labels = dict(CATEGORY_CHOICES)
    by_category = sorted(
        (
            {"category": c, "label": labels.get(c, c), "count": len(g), "avg_engagement": _avg(r["engagement_rate"] for r in g)}
            for c, g in cat_rows.items()
        ),
        key=lambda x: -x["count"],
    )
    missing_category = sum(1 for r in rows if not r["categories"])

    # ---- cities -----------------------------------------------------------
    cities = Counter(r["location"].split(",")[0].strip() for r in rows if r["location"])
    top_cities = [{"city": c, "count": n} for c, n in cities.most_common(8)]

    # ---- top engagement (accounts with a real audience) ---------------------
    ranked = sorted(
        (r for r in rows if r["engagement_rate"] is not None and (r["followers"] or 0) >= 10_000),
        key=lambda r: -r["engagement_rate"],
    )[:5]
    top_engagement = [
        {
            "id": str(r["id"]), "handle": r["handle"], "name": r["name"], "profile_pic_url": r["profile_pic_url"],
            "followers": r["followers"], "engagement_rate": r["engagement_rate"], "tier": r["tier"], "is_ugc": r["is_ugc"],
        }
        for r in ranked
    ]

    # ---- campaigns --------------------------------------------------------
    campaigns = list(Campaign.objects.filter(workspace=workspace).order_by("-created_at")[:12])
    summaries = build_summaries(workspace, [c.pk for c in campaigns])
    campaign_rows = [
        {
            "id": str(c.pk), "name": c.name, "brand": c.brand, "status": c.status, "currency": c.currency,
            "budget": c.budget, "committed": summaries[c.pk]["committed"],
            "creators": sum(summaries[c.pk]["status_counts"].values()),
        }
        for c in campaigns
    ]
    pipeline = Counter(
        CampaignInfluencer.objects.filter(workspace=workspace).values_list("status", flat=True)
    )

    # ---- sync health (oldest -> newest) -----------------------------------
    logs = list(SyncLog.objects.filter(workspace=workspace).order_by("-started_at")[:14])[::-1]
    sync_runs = [
        {
            "id": str(log.pk), "started_at": log.started_at, "status": log.status, "trigger": log.trigger,
            "succeeded": log.succeeded, "failed": log.failed, "total": log.total,
        }
        for log in logs
    ]

    return {
        "summary": summary,
        "by_tier": by_tier,
        "by_category": by_category,
        "missing_category": missing_category,
        "top_cities": top_cities,
        "top_engagement": top_engagement,
        "campaigns": campaign_rows,
        "pipeline": {status: pipeline.get(status, 0) for status, _ in CampaignInfluencer.Status.choices},
        "sync_runs": sync_runs,
    }

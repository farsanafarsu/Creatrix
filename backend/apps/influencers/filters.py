"""
Query-string filtering for the influencer table.

    ?search=   handle, name, city or tag
    ?category= fashion | fitness | ...
    ?size=     nano | micro | macro | mega | ugc | untiered
    ?ugc=      1 (UGC creators only; combines with any size)
    ?location= place name; matches every spelling (see locations.py)
    ?status=   synced | attention | failed | never | has_prices | has_contact
    ?tag=      exact tag
    ?sort=     followers | engagement | synced | name | newest
    ?ids=      comma separated ids (used by "export selected")
"""

from django.db.models import Q

from apps.core.serializers import is_valid_object_id

from .locations import filter_by_place
from .models import SyncStatus

SORTS = {
    "followers": ["-followers", "handle"],
    "engagement": ["-engagement_rate", "-followers"],
    "synced": ["-last_synced_at", "-followers"],
    "name": ["name", "handle"],
    "newest": ["-created_at"],
}

PRICED = Q(rate_reel__gt=0) | Q(rate_story__gt=0) | Q(rate_post__gt=0)


def has_contact_q():
    return ~(Q(phone="") & Q(email=""))


def apply_filters(queryset, params):
    search = (params.get("search") or "").strip().lstrip("@")
    if search:
        queryset = queryset.filter(
            Q(handle__icontains=search)
            | Q(name__icontains=search)
            | Q(location__icontains=search)
            | Q(tags__contains=[search.lower()])
        )

    category = params.get("category")
    if category:
        queryset = queryset.filter(categories__contains=[category])

    size = params.get("size")
    if size == "ugc":
        queryset = queryset.filter(is_ugc=True)
    elif size == "untiered":
        queryset = queryset.filter(tier__isnull=True)
    elif size:
        queryset = queryset.filter(tier=size)

    if params.get("ugc") == "1":
        queryset = queryset.filter(is_ugc=True)

    status = params.get("status")
    if status == "synced":
        queryset = queryset.filter(sync_status=SyncStatus.SUCCESS)
    elif status == "attention":
        queryset = queryset.filter(needs_attention=True)
    elif status == "failed":
        queryset = queryset.filter(sync_status__in=[SyncStatus.FAILED, SyncStatus.NOT_FOUND])
    elif status == "never":
        queryset = queryset.filter(sync_status=SyncStatus.NEVER)
    elif status == "has_prices":
        queryset = queryset.filter(PRICED)
    elif status == "has_contact":
        queryset = queryset.filter(has_contact_q())

    tag = params.get("tag")
    if tag:
        queryset = queryset.filter(tags__contains=[tag.lower()])

    location = params.get("location")
    if location:
        queryset = filter_by_place(queryset, location)

    ids = [i for i in (params.get("ids") or "").split(",") if is_valid_object_id(i)]
    if ids:
        queryset = queryset.filter(pk__in=ids)

    return queryset.order_by(*SORTS.get(params.get("sort"), SORTS["followers"]))

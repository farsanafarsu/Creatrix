"""
Importer for LynkLead's influencer export (Influencers -> Export, a 31 column CSV).

Every column is kept:
  metrics      -> followers, following, posts, avg likes/comments/reel views
  profile      -> name, Instagram name, bio, website, gender, languages, city/state/country
  activity     -> posts per week, last post, top hashtags, mentions
  contact      -> email (validated; anything odd is kept in notes), phone (Excel ' guard removed)
  pricing      -> post / reel / story price
  categories   -> mapped onto CREATRIX categories; "ugc" sets the UGC flag; anything
                  without a CREATRIX category is kept as a tag so no text is lost
  tags, notes  -> as-is
  status       -> "active" = synced at "Last synced", "not_found" = profile not found

Rows are matched on (workspace, platform, handle), so re-running updates in place.
"""

import csv
import io
import re
import unicodedata
from datetime import datetime
from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError
from django.core.validators import validate_email

from .models import CATEGORY_KEYS, Influencer, SyncStatus, Tag
from .serializers import HANDLE_RE, normalize_handle, normalize_tags

IST = ZoneInfo("Asia/Kolkata")  # LynkLead shows times in Indian time

# LynkLead category text -> CREATRIX category keys
CATEGORY_MAP = {
    "vlog": ["vlogger"], "youtuber": ["vlogger"], "blogger": ["vlogger"],
    "tech vlogger": ["tech", "vlogger"], "fashion vlogger": ["fashion", "vlogger"],
    "food vlogger": ["food", "vlogger"], "food vlog": ["food", "vlogger"],
    "food creator": ["food", "creator"], "cooking": ["food"],
    "actress": ["actor"], "actior": ["actor"],
    "fashion model": ["fashion", "model"], "fashion  model": ["fashion", "model"],
    "fitness model": ["fitness", "model"],
    "celebrity artist": ["celebrity", "artist"],
    "skincare": ["beauty"],
    "lifestyle creator": ["lifestyle", "creator"], "lifestyle influencer": ["lifestyle"],
    "content creator": ["creator"], "digital creator": ["creator"], "reel creator": ["creator"],
    "influencer": ["creator"], "micro reel creator": ["creator"],
    "city influencer": ["creator"], "region influencer": ["creator"], "og influencer": ["creator"],
    "comedy": ["creator"], "entertainer": ["creator"], "entertainment": ["creator"],
    "information": ["creator"], "finance": ["creator"], "interior": ["creator"],
    "mentalist": ["creator"], "pr consultant": ["creator"],
    "interviewer": ["anchor"],
    "nutritionist": ["fitness"], "fitness coach": ["fitness"],
    "baby influencer": ["lifestyle"], "couple influencer": ["lifestyle"], "couple lifestyle": ["lifestyle"],
    "couple vlogger": ["lifestyle", "vlogger"], "family": ["lifestyle"], "parenting": ["lifestyle"],
    "pet": ["lifestyle"],
    "musician": ["artist"], "fashion stylist": ["fashion"],
}


def _int(value):
    value = (value or "").strip()
    return int(float(value)) if value else None


def _float(value):
    value = (value or "").strip()
    return float(value) if value else None


def _list(value, lower=True):
    items = [p.strip() for p in re.split(r"[,;|]", value or "") if p.strip()]
    return [i.lower() for i in items] if lower else items


def _datetime(value):
    value = (value or "").strip()
    if not value:
        return None
    return datetime.strptime(value, "%Y-%m-%d %H:%M").replace(tzinfo=IST)


def _clean_phone(value):
    # LynkLead prefixes some numbers with ' so Excel keeps the leading +
    return re.sub(r"\s*,\s*", ", ", (value or "").replace("'", "").strip())[:30]


def _clean_city(value):
    value = (value or "").strip()
    return value.title() if value.islower() or value.isupper() else value


def map_categories(raw):
    """
    Return (categories, extra_tags, is_ugc) for a LynkLead category cell.
    Synonyms map onto CREATRIX categories and their original wording is kept
    as a tag; text with no CREATRIX equivalent becomes a tag.
    """
    categories, extras, ugc = [], [], False
    raw = unicodedata.normalize("NFKC", raw or "")  # 𝐀𝐫𝐭𝐢𝐬𝐭 -> Artist
    for part in re.split(r"[,/&|.]", raw):
        key = re.sub(r"\s+", " ", part.strip().lower())
        if not key:
            continue
        if key == "ugc":
            ugc = True
            continue
        mapped = CATEGORY_MAP.get(key) or ([key] if key in CATEGORY_KEYS else None)
        if mapped:
            categories.extend(c for c in mapped if c not in categories)
            if key not in CATEGORY_KEYS:
                extras.append(key)  # keep the original wording, e.g. "nutritionist"
        else:
            extras.append(key)
    return categories[:5], extras, ugc


def build(row):
    """One CSV row -> (handle, field dict, extra notes)."""
    handle = normalize_handle(row.get("Instagram"))
    if not HANDLE_RE.match(handle):
        raise ValueError(f"Invalid handle '{row.get('Instagram')}'")

    categories, extra_tags, is_ugc = map_categories(row.get("Category"))
    tags = normalize_tags(_list(unicodedata.normalize("NFKC", row.get("Tags") or "")) + extra_tags)
    is_ugc = is_ugc or "ugc" in tags

    extra_notes = []
    email = (row.get("Email") or "").replace("📩", "").strip().lower()
    if email:
        try:
            validate_email(email)
        except ValidationError:
            extra_notes.append(f"Contact from LynkLead (not a valid email): {email}")
            email = ""

    status = (row.get("Status") or "").strip()
    fields = {
        "name": (row.get("Name") or row.get("Name on Instagram") or "").strip()[:120],
        "ig_name": (row.get("Name on Instagram") or "").strip()[:120],
        "bio": row.get("Bio") or "",
        "website": (row.get("Website") or "").strip()[:500],
        "followers": _int(row.get("Followers")),
        "following": _int(row.get("Following")),
        "posts_count": _int(row.get("Posts")),
        "avg_likes": _int(row.get("Avg likes")),
        "avg_comments": _int(row.get("Avg comments")),
        "avg_reel_views": _int(row.get("Avg reel views")),
        "engagement_rate": _float(row.get("Engagement %")),
        "posts_per_week": _float(row.get("Posts a week")),
        "last_post_at": _datetime(row.get("Last post")),
        "top_hashtags": [h.lstrip("#")[:80] for h in _list(row.get("Top hashtags"))][:30],
        "mentions": [m.lstrip("@")[:60] for m in _list(row.get("Mentions"))][:30],
        "categories": categories,
        "is_ugc": is_ugc,
        "tags": tags[:20],
        "location": _clean_city(row.get("City"))[:120],
        "state": (row.get("State") or "").strip()[:80],
        "country": (row.get("Country") or "").strip()[:80],
        "email": email,
        "phone": _clean_phone(row.get("Phone")),
        "gender": (row.get("Gender") or "").strip()[:10],
        "languages": [lang[:30] for lang in _list(row.get("Language"))],
        "rate_post": _int(row.get("Post price")),
        "rate_reel": _int(row.get("Reel price")),
        "rate_story": _int(row.get("Story price")),
        "rate_currency": "INR",
        "notes": row.get("Notes") or "",
        "last_synced_at": _datetime(row.get("Last synced")),
        "sync_status": {
            "active": SyncStatus.SUCCESS,
            "not_found": SyncStatus.NOT_FOUND,
        }.get(status, SyncStatus.NEVER),
        "sync_error": "Profile not found (from LynkLead)" if status == "not_found" else "",
    }
    if fields["sync_status"] == SyncStatus.SUCCESS and not fields["last_synced_at"]:
        fields["sync_status"] = SyncStatus.NEVER
    return handle, fields, extra_notes


def import_file(workspace, file_obj):
    """Import a LynkLead export. Returns a summary dict."""
    text = file_obj.read()
    if isinstance(text, bytes):
        text = text.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text.lstrip("﻿")))
    if "Instagram" not in (reader.fieldnames or []):
        raise ValueError("This doesn't look like a LynkLead export (no 'Instagram' column).")

    created = updated = 0
    errors, all_tags = [], set()
    for line, row in enumerate(reader, start=2):
        try:
            handle, fields, extra_notes = build(row)
        except (ValueError, TypeError) as exc:
            errors.append({"row": line, "error": str(exc)})
            continue

        inf = Influencer.objects.filter(workspace=workspace, platform="instagram", handle=handle).first()
        is_new = inf is None
        if is_new:
            inf = Influencer(workspace=workspace, platform="instagram", handle=handle)
        for key, value in fields.items():
            setattr(inf, key, value)
        if extra_notes:
            inf.notes = "\n".join([inf.notes, *extra_notes]).strip()
        inf.source = "lynklead"
        inf.save()  # recomputes tier, engagement and needs_attention

        all_tags.update(inf.tags)
        created += is_new
        updated += not is_new

    Tag.ensure(workspace, all_tags)
    return {"created": created, "updated": updated, "errors": errors}

"""
CSV import / export for influencers.

Import is two steps:
  1. preview: read headers + first rows, suggest a column mapping
  2. import:  apply the user's mapping, upsert on (workspace, platform, handle)
"""

import csv
import io
import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.http import HttpResponse
from django.utils import timezone

from .models import CATEGORY_KEYS, Influencer, Tag
from .serializers import HANDLE_RE, normalize_handle, normalize_tags

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_ROWS = 5000

# Target fields a CSV column can map to, with header aliases for auto-mapping.
IMPORT_FIELDS = {
    "handle": ["handle", "username", "instagram", "ig handle", "instagram handle", "account", "user"],
    "name": ["name", "full name", "creator", "influencer", "influencer name"],
    "platform": ["platform", "network"],
    "followers": ["followers", "follower count", "followers count", "audience"],
    "following": ["following", "follows"],
    "posts_count": ["posts", "posts count", "media count", "post count"],
    "avg_likes": ["avg likes", "average likes", "likes"],
    "avg_comments": ["avg comments", "average comments", "comments"],
    "engagement_rate": ["engagement", "engagement rate", "er", "engagement %", "er %"],
    "categories": ["category", "categories", "niche", "genre"],
    "tags": ["tags", "labels"],
    "location": ["location", "city", "based in"],
    "phone": ["phone", "mobile", "phone number", "whatsapp", "contact number"],
    "email": ["email", "email address", "mail"],
    "rate_reel": ["reel", "reel rate", "rate reel", "reel price"],
    "rate_story": ["story", "story rate", "rate story", "story price"],
    "rate_post": ["post", "post rate", "rate post", "post price", "static post"],
    "rate_currency": ["currency"],
    "is_ugc": ["ugc", "is ugc", "ugc creator"],
    "notes": ["notes", "comment", "remarks"],
}

INT_FIELDS = {"followers", "following", "posts_count", "avg_likes", "avg_comments", "rate_reel", "rate_story", "rate_post"}

EXPORT_COLUMNS = [
    ("handle", lambda i: i.handle),
    ("name", lambda i: i.name),
    ("platform", lambda i: i.platform),
    ("followers", lambda i: i.followers if i.followers is not None else ""),
    ("following", lambda i: i.following if i.following is not None else ""),
    ("posts", lambda i: i.posts_count if i.posts_count is not None else ""),
    ("engagement_rate", lambda i: i.engagement_rate if i.engagement_rate is not None else ""),
    ("tier", lambda i: i.tier or ""),
    ("ugc", lambda i: "yes" if i.is_ugc else "no"),
    ("categories", lambda i: ";".join(i.categories)),
    ("tags", lambda i: ";".join(i.tags)),
    ("location", lambda i: i.location),
    ("phone", lambda i: i.phone),
    ("email", lambda i: i.email),
    ("reel_rate", lambda i: i.rate_reel or ""),
    ("story_rate", lambda i: i.rate_story or ""),
    ("post_rate", lambda i: i.rate_post or ""),
    ("currency", lambda i: i.rate_currency),
    ("sync_status", lambda i: i.sync_status),
    ("last_synced_at", lambda i: i.last_synced_at.isoformat() if i.last_synced_at else ""),
    ("notes", lambda i: i.notes),
    ("gender", lambda i: i.gender),
    ("languages", lambda i: ";".join(i.languages)),
    ("website", lambda i: i.website),
    ("avg_likes", lambda i: i.avg_likes if i.avg_likes is not None else ""),
    ("avg_comments", lambda i: i.avg_comments if i.avg_comments is not None else ""),
    ("avg_reel_views", lambda i: i.avg_reel_views if i.avg_reel_views is not None else ""),
    ("posts_per_week", lambda i: i.posts_per_week if i.posts_per_week is not None else ""),
    ("last_post_at", lambda i: i.last_post_at.isoformat() if i.last_post_at else ""),
    ("top_hashtags", lambda i: ";".join(i.top_hashtags)),
    ("bio", lambda i: i.bio),
]


# ----------------------------------------------------------------------
# Export
# ----------------------------------------------------------------------
def export_response(queryset):
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([name for name, _ in EXPORT_COLUMNS])
    for inf in queryset.iterator():
        writer.writerow([getter(inf) for _, getter in EXPORT_COLUMNS])
    stamp = timezone.now().strftime("%Y%m%d-%H%M")
    response = HttpResponse(buffer.getvalue(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="creatrix-influencers-{stamp}.csv"'
    return response


# ----------------------------------------------------------------------
# Parsing helpers
# ----------------------------------------------------------------------
class ImportFileError(Exception):
    pass


def read_csv(upload):
    """Return (headers, rows) from an uploaded file."""
    if upload is None:
        raise ImportFileError("Choose a CSV file to upload.")
    if upload.size > MAX_FILE_BYTES:
        raise ImportFileError("File is larger than 5 MB.")
    raw = upload.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")
    reader = csv.DictReader(io.StringIO(text))
    headers = [h.strip() for h in (reader.fieldnames or []) if h and h.strip()]
    if not headers:
        raise ImportFileError("The file has no header row.")
    rows = []
    for row in reader:
        rows.append({(k or "").strip(): (v or "").strip() for k, v in row.items() if k})
        if len(rows) > MAX_ROWS:
            raise ImportFileError(f"Too many rows (max {MAX_ROWS}).")
    return headers, rows


def _normalize_header(value):
    return re.sub(r"[^a-z0-9%]+", " ", value.lower()).strip()


def suggest_mapping(headers):
    """Map each target field to the best matching CSV header (or None)."""
    normalized = {_normalize_header(h): h for h in headers}
    mapping = {}
    for field, aliases in IMPORT_FIELDS.items():
        mapping[field] = next((normalized[a] for a in aliases if a in normalized), None)
    return mapping


def parse_count(value):
    """'12,500' -> 12500, '1.2M' -> 1200000, '85k' -> 85000, '' -> None."""
    if value in (None, ""):
        return None
    text = str(value).strip().lower().replace(",", "").replace("₹", "").replace("$", "")
    match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*([km]|l|lakh|cr)?", text)
    if not match:
        raise ValueError(f"'{value}' is not a number")
    number = float(match.group(1))
    multiplier = {"k": 1_000, "m": 1_000_000, "l": 100_000, "lakh": 100_000, "cr": 10_000_000}.get(match.group(2), 1)
    return int(round(number * multiplier))


def parse_list(value):
    return [p.strip() for p in re.split(r"[;|,]", value or "") if p.strip()]


def parse_bool(value):
    return str(value).strip().lower() in {"1", "yes", "y", "true", "ugc", "x"}


def build_record(row, mapping):
    """Turn one CSV row into Influencer field values. Raises ValueError."""
    def cell(field):
        column = mapping.get(field)
        return row.get(column, "").strip() if column else ""

    handle = normalize_handle(cell("handle"))
    if not handle:
        raise ValueError("Missing handle")
    if not HANDLE_RE.match(handle):
        raise ValueError(f"Invalid handle '@{handle}'")

    record = {"handle": handle}
    for field in INT_FIELDS:
        if mapping.get(field):
            record[field] = parse_count(cell(field))

    if mapping.get("engagement_rate") and cell("engagement_rate"):
        try:
            record["engagement_rate"] = round(float(cell("engagement_rate").rstrip("%")), 2)
        except ValueError:
            raise ValueError(f"Invalid engagement '{cell('engagement_rate')}'") from None

    for field in ("name", "location", "phone", "notes"):
        if mapping.get(field):
            record[field] = cell(field)

    if mapping.get("platform") and cell("platform"):
        record["platform"] = cell("platform").lower()
        if record["platform"] not in ("instagram", "youtube", "tiktok"):
            raise ValueError(f"Unknown platform '{record['platform']}'")

    if mapping.get("email") and cell("email"):
        try:
            validate_email(cell("email"))
        except DjangoValidationError:
            raise ValueError(f"Invalid email '{cell('email')}'") from None
        record["email"] = cell("email").lower()

    if mapping.get("categories"):
        record["categories"] = [c for c in (x.lower() for x in parse_list(cell("categories"))) if c in CATEGORY_KEYS]
    if mapping.get("tags"):
        record["tags"] = normalize_tags(parse_list(cell("tags")))
    if mapping.get("rate_currency") and cell("rate_currency"):
        record["rate_currency"] = cell("rate_currency").upper()[:3]
    if mapping.get("is_ugc"):
        record["is_ugc"] = parse_bool(cell("is_ugc"))
    return record


def import_rows(workspace, rows, mapping, update_existing=True):
    """Upsert rows. Returns a summary dict with per-row errors."""
    if not mapping.get("handle"):
        raise ImportFileError("Map a column to 'handle' (required).")

    created = updated = skipped = 0
    errors, all_tags = [], set()
    for index, row in enumerate(rows, start=2):  # row 1 is the header
        try:
            record = build_record(row, mapping)
        except ValueError as exc:
            errors.append({"row": index, "error": str(exc)})
            continue

        platform = record.pop("platform", "instagram")
        existing = Influencer.objects.filter(workspace=workspace, platform=platform, handle=record["handle"]).first()
        if existing and not update_existing:
            skipped += 1
            continue

        inf = existing or Influencer(workspace=workspace, platform=platform, source="csv")
        for key, value in record.items():
            if value is None or value == "" or value == []:
                continue  # never wipe existing data with blank cells
            if key == "tags" and existing:
                value = normalize_tags(existing.tags + value)
            setattr(inf, key, value)
        inf.save()
        all_tags.update(inf.tags)
        if existing:
            updated += 1
        else:
            created += 1

    Tag.ensure(workspace, all_tags)
    return {"created": created, "updated": updated, "skipped": skipped, "errors": errors[:200], "error_count": len(errors)}

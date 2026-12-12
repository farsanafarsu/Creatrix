"""
Turns free-text locations into clean place names for the Location filter.

Teams type the same city many ways ("Bengaluru", "BANGALORE", "blr") and put
several in one cell ("Kochi , Thrissur"). The stored text is never changed;
this only decides which places a creator is listed under.
"""

import re
import unicodedata
from collections import Counter

# Every spelling seen so far -> the name shown in the filter. Add new ones here.
PLACES = {
    "Abu Dhabi": ["abudhabi"],
    "Alappuzha": ["alleppey"],
    "Bangalore": ["bengaluru", "banglore", "bengalore", "blr"],
    "Calicut": ["kozhikode"],
    "Chennai": ["madras"],
    "Coimbatore": [],
    "Coorg": ["kodagu"],
    "Delhi": ["new delhi", "del"],
    "Dubai": [],
    "Goa": [],
    "Hyderabad": [],
    "Indore": [],
    "Jaipur": [],
    "Kannur": [],
    "Kasaragod": ["kasargod", "kasarkode"],
    "Kerala": [],
    "Kochi": ["cochin", "ernakulam", "vytila", "vyttila"],
    "Kolkata": ["calcutta"],
    "Kollam": [],
    "Kottayam": [],
    "Malappuram": ["malapuram"],
    "Mumbai": ["bombay"],
    "Odisha": ["orissa"],
    "Palakkad": ["palakad"],
    "Pathanamthitta": [],
    "Pune": ["poona"],
    "Tamil Nadu": ["tamilnadu"],
    "Thrissur": ["trissur", "trichur"],
    "Trivandrum": ["thiruvananthapuram", "tvm"],
    "UAE": ["united arab emirates"],
}
LOOKUP = {spelling: place for place, others in PLACES.items() for spelling in [place.lower(), *others]}
IGNORED = {"india", "na", "nil", "none"}

# Small-capital letters from decorative Instagram text, which NFKC leaves alone.
SMALL_CAPS = str.maketrans("ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ", "abcdefghijklmnoprstuvwyz")


def _split_known(text):
    """'chennai kochi' -> both places; None if any word isn't a known place."""
    words, found, i = text.split(), [], 0
    while i < len(words):
        for size in (3, 2, 1):
            place = LOOKUP.get(" ".join(words[i:i + size]))
            if place:
                found.append(place)
                i += size
                break
        else:
            return None
    return found


def places_in(text):
    """Place names in one location cell, without duplicates."""
    text = unicodedata.normalize("NFKC", text or "").translate(SMALL_CAPS).lower()
    places = []
    for part in re.split(r"[,|/&;\-–•]+|\band\b", text):
        if re.search(r"[@\d]", part):  # emails, pincodes
            continue
        part = re.sub(r"[\W_]+", " ", part).strip()  # emoji, dots, extra spaces
        if not part or part in IGNORED:
            continue
        places.extend(_split_known(part) or [part.title()])
    return list(dict.fromkeys(places))


def location_options(queryset):
    """[{value, label, count}] for the dropdown, most common first."""
    counts = Counter(p for text in queryset.exclude(location="").values_list("location", flat=True) for p in places_in(text))
    return [{"value": p, "label": p, "count": n} for p, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))]


def filter_by_place(queryset, place):
    """Creators listed under `place`, whatever way their location was typed."""
    wanted = set(places_in(place))
    stored = set(queryset.exclude(location="").values_list("location", flat=True))
    return queryset.filter(location__in=[text for text in stored if wanted & set(places_in(text))])

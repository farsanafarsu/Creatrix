"""
Tier calculation. Thresholds live in config/tiers.py (TIER_CONFIG).

    Nano   under 10K      (can be switched off: ENABLE_NANO_TIER=false)
    Micro  10K to 100K
    Macro  100K to 1M
    Mega   1M+

Accounts below the smallest active tier get no tier (None, shown as
"Untiered"). UGC is a separate manual flag, not a tier.
"""

from django.conf import settings


def active_tiers(config=None):
    config = config or settings.TIER_CONFIG
    tiers = config["TIERS"]
    if not config.get("ENABLE_NANO"):
        tiers = [t for t in tiers if t[0] != "nano"]
    return tiers


def calculate_tier(followers, config=None):
    """Return the tier key for a follower count, or None."""
    if followers is None:
        return None
    for key, _label, low, high in active_tiers(config):
        if followers >= low and (high is None or followers < high):
            return key
    return None


def tier_choices(config=None):
    return [(key, label) for key, label, _low, _high in active_tiers(config)]


def tier_range(key, config=None):
    """(min, max) follower range for a tier key; used by the Size filter."""
    for k, _label, low, high in active_tiers(config):
        if k == key:
            return low, high
    return None

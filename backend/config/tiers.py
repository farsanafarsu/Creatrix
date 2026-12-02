"""
Influencer size tiers: the ONE place to change thresholds.

Tiers are computed from follower count every time an influencer is saved or
synced (see apps/influencers/tiers.py). "UGC" is not a tier: it is a manual
flag (Influencer.is_ugc) that can sit alongside any tier.

Each entry: (key, label, min_followers inclusive, max_followers exclusive or None).
Order matters: smallest first.
"""

import os

ENABLE_NANO_TIER = os.getenv("ENABLE_NANO_TIER", "false").strip().lower() in {"1", "true", "yes", "on"}

TIER_CONFIG = {
    "ENABLE_NANO": ENABLE_NANO_TIER,
    "TIERS": [
        # Nano is only used when ENABLE_NANO is True.
        ("nano", "Nano", 0, 10_000),
        ("micro", "Micro", 10_000, 100_000),
        ("macro", "Macro", 100_000, 1_000_000),
        ("mega", "Mega", 1_000_000, None),
    ],
}

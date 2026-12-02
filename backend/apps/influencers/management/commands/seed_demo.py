"""
python manage.py seed_demo

Creates (or resets) the demo workspace:
  * user      demo@creatrix.com / Demo@12345
  * workspace "Creatrix Demo Agency" (slug: demo-agency)
  * 60 fictional influencers across every tier, category and Indian cities
  * a mock Instagram connection, 3 campaigns and some sync history

Running it again wipes and recreates the demo workspace's data.
"""

import math
import random
from datetime import date, timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User, Workspace, WorkspaceMember
from apps.campaigns.models import Campaign, CampaignInfluencer
from apps.influencers.models import CATEGORY_KEYS, Influencer, SyncStatus, Tag
from apps.instagram.instagram_service import MockInstagramClient
from apps.instagram.models import InstagramConnection, SyncLog

DEMO_EMAIL = "demo@creatrix.com"
DEMO_PASSWORD = "Demo@12345"
WORKSPACE_SLUG = "demo-agency"

FIRST = [
    "Aarav", "Ananya", "Vihaan", "Diya", "Kabir", "Ira", "Reyansh", "Myra", "Arjun", "Saanvi",
    "Ishaan", "Kiara", "Rohan", "Meher", "Aditya", "Tara", "Nikhil", "Zoya", "Dev", "Riya",
    "Kunal", "Naina", "Siddharth", "Avni", "Yash", "Pooja", "Rahul", "Sneha", "Varun", "Aisha",
]
LAST = [
    "Mehta", "Iyer", "Kapoor", "Reddy", "Sharma", "Nair", "Gupta", "Bose", "Malhotra", "Pillai",
    "Chopra", "Rao", "Sethi", "Menon", "Joshi", "Das", "Khanna", "Verma", "Kulkarni", "Banerjee",
]
CITIES = [
    "Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai", "Kolkata", "Pune", "Ahmedabad",
    "Jaipur", "Goa", "Chandigarh", "Kochi", "Lucknow", "Indore", "Gurugram",
]
HANDLE_STYLES = ["{f}.{l}", "{f}{l}", "the{f}{l}", "{f}_{l}", "{f}.{c}", "{f}eats", "{f}.creates", "{f}{l}official"]
CATEGORY_HANDLE_HINT = {
    "fashion": "style", "fitness": "fit", "tech": "tech", "food": "eats", "travel": "travels",
    "beauty": "glow", "vlogger": "vlogs", "celebrity": "official", "artist": "art",
}
TAGS = ["diwali-2026", "repeat-collab", "high-roi", "south-india", "budget-friendly", "premium", "quick-turnaround"]
NOTES = [
    "Very responsive on WhatsApp. Prefers barter + fee for food brands.",
    "Delivered on time for the last two campaigns. Audience skews 18-24.",
    "Manager handles all brand deals; loop in for contracts.",
    "Great reel quality, slower on approvals. Budget an extra 3 days.",
    "",
    "",
]

# (count, follower range) per size bucket: 60 total.
BUCKETS = [
    (6, (2_500, 9_800)),          # under 10K (Nano when ENABLE_NANO_TIER is on)
    (24, (11_000, 98_000)),       # Micro
    (20, (105_000, 950_000)),     # Macro
    (10, (1_050_000, 8_500_000)), # Mega
]

# Rough INR rate cards per follower bucket: (reel, story, post).
RATE_CARDS = [
    (3_000, 1_000, 2_000),
    (12_000, 4_000, 8_000),
    (60_000, 18_000, 40_000),
    (350_000, 90_000, 220_000),
]


class Command(BaseCommand):
    help = "Seed the demo workspace with a user and 60 influencers."

    def handle(self, *args, **options):
        rng = random.Random(2026)
        user, workspace = self.ensure_user_and_workspace()

        # Reset the demo workspace's data.
        CampaignInfluencer.objects.filter(workspace=workspace).delete()
        Campaign.objects.filter(workspace=workspace).delete()
        Influencer.objects.filter(workspace=workspace).delete()
        Tag.objects.filter(workspace=workspace).delete()
        SyncLog.objects.filter(workspace=workspace).delete()

        influencers = self.create_influencers(workspace, rng)
        Tag.ensure(workspace, TAGS)
        InstagramConnection.objects.update_or_create(
            workspace=workspace, defaults={"username": "creatrix.demo", "ig_user_id": "", "access_token": ""}
        )
        self.create_campaigns(workspace, influencers, rng)
        self.create_sync_logs(workspace, [i.handle for i in influencers])

        self.stdout.write(self.style.SUCCESS(f"Seeded {len(influencers)} influencers into '{workspace.name}'."))
        self.stdout.write(f"Log in with {DEMO_EMAIL} / {DEMO_PASSWORD}")

    # ------------------------------------------------------------------
    def ensure_user_and_workspace(self):
        user = User.objects.filter(email=DEMO_EMAIL).first()
        if user is None:
            user = User.objects.create_user(email=DEMO_EMAIL, password=DEMO_PASSWORD, full_name="Demo Manager")
        else:
            user.set_password(DEMO_PASSWORD)
            user.save()
        workspace = Workspace.objects.filter(slug=WORKSPACE_SLUG).first()
        if workspace is None:
            workspace = Workspace.objects.create(name="Creatrix Demo Agency", slug=WORKSPACE_SLUG, owner=user)
        WorkspaceMember.objects.get_or_create(workspace=workspace, user=user, defaults={"role": "owner"})
        return user, workspace

    def create_influencers(self, workspace, rng):
        mock = MockInstagramClient(delay=0)
        now = timezone.now()
        used_handles = set()
        specs = []
        for bucket_index, (count, (low, high)) in enumerate(BUCKETS):
            for _ in range(count):
                # Log-uniform: more accounts near the bottom of each range.
                specs.append((bucket_index, int(10 ** rng.uniform(math.log10(low), math.log10(high)))))
        rng.shuffle(specs)

        created = []
        for i, (bucket, followers) in enumerate(specs):
            first, last = rng.choice(FIRST), rng.choice(LAST)
            category = CATEGORY_KEYS[i % len(CATEGORY_KEYS)]
            # Celebrities are mostly big accounts; make that look realistic.
            if bucket == 3 and rng.random() < 0.5:
                category = "celebrity"
            categories = [category]
            if rng.random() < 0.35:
                extra = rng.choice([c for c in CATEGORY_KEYS if c not in ("celebrity", category)])
                categories.append(extra)

            handle = self.make_handle(rng, first, last, category, used_handles)
            name = f"{first} {last}"
            profile = mock.build_profile(handle, followers, name=name)

            inf = Influencer(
                workspace=workspace,
                platform="instagram",
                handle=handle,
                name=name,
                profile_pic_url=profile.profile_pic_url,
                bio=f"{category.title()} creator from {rng.choice(CITIES)} | Collabs: DM or email",
                followers=profile.followers,
                following=profile.following,
                posts_count=profile.posts_count,
                avg_likes=profile.avg_likes,
                avg_comments=profile.avg_comments,
                avg_reel_views=profile.avg_reel_views,
                recent_posts=profile.recent_posts,
                is_ugc=rng.random() < 0.16,
                categories=categories,
                location=f"{rng.choice(CITIES)}, India",
                tags=rng.sample(TAGS, k=rng.choice([0, 1, 1, 2])),
                notes=rng.choice(NOTES),
                sync_status=SyncStatus.SUCCESS,
                last_synced_at=now - timedelta(hours=rng.randint(1, 30), minutes=rng.randint(0, 59)),
            )

            if rng.random() < 0.7:  # 70% have a rate card
                reel, story, post = RATE_CARDS[bucket]
                jitter = rng.uniform(0.7, 1.6)
                inf.rate_reel = _round_price(reel * jitter)
                inf.rate_story = _round_price(story * jitter) if rng.random() < 0.85 else None
                inf.rate_post = _round_price(post * jitter) if rng.random() < 0.7 else None
            if rng.random() < 0.6:
                inf.email = f"{handle.replace('.', '').replace('_', '')}@gmail.com"
            if rng.random() < 0.45:
                inf.phone = f"+91 9{rng.randint(100000000, 999999999)}"

            created.append(inf)

        # A few records that need attention, for a realistic dashboard.
        created[3].sync_status, created[3].sync_error = SyncStatus.FAILED, "Temporary error from Instagram."
        created[11].sync_status, created[11].sync_error = SyncStatus.NOT_FOUND, "Profile not found or not a Business/Creator account."
        created[19].categories = []
        for idx in (25, 37):
            created[idx].sync_status, created[idx].last_synced_at = SyncStatus.NEVER, None

        for inf in created:
            inf.save()
        return created

    def make_handle(self, rng, first, last, category, used):
        for _ in range(20):
            style = rng.choice(HANDLE_STYLES)
            handle = style.format(f=first.lower(), l=last.lower(), c=CATEGORY_HANDLE_HINT[category])
            if handle not in used and len(handle) <= 30:
                used.add(handle)
                return handle
        handle = f"{first.lower()}.{last.lower()}{rng.randint(10, 99)}"
        used.add(handle)
        return handle

    def create_campaigns(self, workspace, influencers, rng):
        today = date.today()
        campaigns = [
            ("Diwali Glow Edit", "Lumiere Skin", 1_200_000, today - timedelta(days=20), today + timedelta(days=10), "active", ["beauty", "fashion"]),
            ("Monsoon Fitness Challenge", "StrideX Sportswear", 800_000, today - timedelta(days=60), today - timedelta(days=15), "completed", ["fitness"]),
            ("Weekend Getaways Q1", "Roamly Stays", 1_500_000, today + timedelta(days=15), today + timedelta(days=75), "draft", ["travel", "food"]),
        ]
        statuses = ["shortlisted", "contacted", "confirmed", "posted", "paid"]
        for name, brand, budget, start, end, status, cats in campaigns:
            campaign = Campaign.objects.create(
                workspace=workspace, name=name, brand=brand, budget=budget,
                start_date=start, end_date=end, status=status,
            )
            pool = [i for i in influencers if set(i.categories) & set(cats)][:8]
            for inf in pool:
                if status == "completed":
                    entry_status = rng.choice(["posted", "paid", "paid"])
                elif status == "draft":
                    entry_status = rng.choice(["shortlisted", "shortlisted", "contacted"])
                else:
                    entry_status = rng.choice(statuses)
                CampaignInfluencer.objects.create(
                    workspace=workspace, campaign=campaign, influencer=inf, status=entry_status,
                    agreed_rate=inf.rate_reel if entry_status in ("confirmed", "posted", "paid") else None,
                )

    def create_sync_logs(self, workspace, handles):
        """Twelve days of daily runs, with a few realistic failures."""
        now = timezone.now()
        failures = [0, 1, 0, 0, 3, 0, 0, 2, 0, 0, 1, 2]
        for days_ago, failed in zip(range(12, 0, -1), failures):
            started = (now - timedelta(days=days_ago)).replace(hour=3, minute=0, second=0, microsecond=0)
            ok = 60 - failed
            log = SyncLog.objects.create(
                workspace=workspace, trigger="scheduled", mode="mock",
                status="partial" if failed else "success",
                total=60, succeeded=ok, failed=failed, finished_at=started + timedelta(minutes=2),
                message=f"Synced {ok} of 60 profiles.",
                errors=[
                    {"handle": handles[(days_ago * 7 + i) % len(handles)], "error": "Temporary error from Instagram."}
                    for i in range(failed)
                ],
            )
            SyncLog.objects.filter(pk=log.pk).update(started_at=started)


def _round_price(value):
    return int(round(value / 500.0)) * 500

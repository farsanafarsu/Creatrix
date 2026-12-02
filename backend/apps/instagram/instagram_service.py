"""
Instagram data service.

Two clients share one interface, `fetch_profile(handle, current=None) -> ProfileData`:

* GraphAPIClient: Instagram Graph API "Business Discovery". The connected
  account (an Instagram Business/Creator account linked to a Facebook Page)
  reads public metrics of other Business/Creator profiles:
      GET /{ig-user-id}?fields=business_discovery.username(<handle>){...}
  Personal (non-business) profiles are not visible through this API and come
  back as ProfileNotFound.

* MockInstagramClient: realistic fake data, used automatically when the
  workspace connection has no access token (or INSTAGRAM_MODE=mock). Lets the
  whole app be demoed without API keys.
"""

import hashlib
import logging
import random
import time
from dataclasses import dataclass, field
from datetime import timedelta

import requests
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger("creatrix.instagram")


# ----------------------------------------------------------------------
# Errors
# ----------------------------------------------------------------------
class InstagramError(Exception):
    """A sync failure for one profile. `retryable` errors may succeed later."""

    retryable = False


class ProfileNotFound(InstagramError):
    pass


class RateLimited(InstagramError):
    """Graph API usage limit reached. The run should stop and resume later."""

    retryable = True


class AuthError(InstagramError):
    """Token expired / revoked. Stops the run: every request would fail."""


# ----------------------------------------------------------------------
# Data shape returned by every client
# ----------------------------------------------------------------------
@dataclass
class ProfileData:
    username: str
    name: str = ""
    bio: str = ""
    profile_pic_url: str = ""
    followers: int | None = None
    following: int | None = None
    posts_count: int | None = None
    avg_likes: int | None = None
    avg_comments: int | None = None
    avg_reel_views: int | None = None
    recent_posts: list = field(default_factory=list)


def summarize_posts(posts):
    """Average likes/comments over recent posts and plays over recent reels."""
    if not posts:
        return None, None, None
    likes = [p.get("likes") or 0 for p in posts]
    comments = [p.get("comments") or 0 for p in posts]
    views = [p["views"] for p in posts if p.get("type") == "reel" and p.get("views")]
    avg = lambda xs: int(round(sum(xs) / len(xs))) if xs else None  # noqa: E731
    return avg(likes), avg(comments), avg(views)


def resolve_mode(connection):
    configured = settings.INSTAGRAM.get("MODE", "auto")
    if configured in ("mock", "live"):
        return configured
    return "live" if connection is not None and connection.access_token else "mock"


def get_client(connection):
    if resolve_mode(connection) == "live":
        return GraphAPIClient(connection.ig_user_id, connection.access_token)
    return MockInstagramClient()


# ----------------------------------------------------------------------
# Live client
# ----------------------------------------------------------------------
class GraphAPIClient:
    BASE_URL = "https://graph.facebook.com"
    # Graph API error codes that mean "slow down".
    RATE_LIMIT_CODES = {4, 17, 32, 613, 80001, 80002}
    AUTH_CODES = {102, 190}
    MEDIA_FIELDS = "id,caption,like_count,comments_count,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp"

    def __init__(self, ig_user_id, access_token):
        if not ig_user_id or not access_token:
            raise AuthError("Instagram connection is missing the IG user id or access token.")
        self.ig_user_id = ig_user_id
        self.access_token = access_token
        self.timeout = settings.INSTAGRAM["REQUEST_TIMEOUT"]
        self.max_retries = settings.INSTAGRAM["MAX_RETRIES"]
        self.delay = settings.INSTAGRAM["REQUEST_DELAY"]
        self.version = settings.INSTAGRAM["GRAPH_API_VERSION"]

    def _fields(self, handle):
        return (
            f"business_discovery.username({handle})"
            "{username,name,biography,profile_picture_url,followers_count,follows_count,media_count,"
            f"media.limit(12){{{self.MEDIA_FIELDS}}}}}"
        )

    def _request(self, handle):
        url = f"{self.BASE_URL}/{self.version}/{self.ig_user_id}"
        params = {"fields": self._fields(handle), "access_token": self.access_token}
        for attempt in range(self.max_retries + 1):
            try:
                resp = requests.get(url, params=params, timeout=self.timeout)
            except requests.RequestException as exc:
                if attempt == self.max_retries:
                    raise InstagramError(f"Network error: {exc.__class__.__name__}") from exc
                time.sleep(2**attempt)
                continue

            if resp.status_code == 200:
                return resp.json()

            error = (resp.json() if resp.content else {}).get("error", {})
            code, subcode = error.get("code"), error.get("error_subcode")
            message = error.get("message", f"HTTP {resp.status_code}")

            if code in self.RATE_LIMIT_CODES or resp.status_code == 429:
                raise RateLimited(f"Instagram rate limit reached ({code}). Try again later.")
            if code in self.AUTH_CODES:
                raise AuthError("Instagram access token is invalid or expired. Reconnect the account.")
            if code == 110 or subcode == 2207013 or "cannot find user" in message.lower():
                raise ProfileNotFound("Profile not found or not a Business/Creator account.")
            if resp.status_code >= 500 and attempt < self.max_retries:
                time.sleep(2**attempt)  # transient server error: back off and retry
                continue
            raise InstagramError(message[:250])
        raise InstagramError("Request failed after retries.")

    def fetch_profile(self, handle, current=None):
        payload = self._request(handle)
        if self.delay:
            time.sleep(self.delay)  # spread requests out to stay under rate limits
        data = payload.get("business_discovery")
        if not data:
            raise ProfileNotFound("Profile not found.")

        posts = []
        for media in (data.get("media") or {}).get("data", []):
            is_reel = media.get("media_product_type") == "REELS"
            posts.append(
                {
                    "id": media.get("id"),
                    "type": "reel" if is_reel else media.get("media_type", "IMAGE").lower(),
                    "caption": (media.get("caption") or "")[:280],
                    "likes": media.get("like_count"),
                    "comments": media.get("comments_count"),
                    # Business Discovery does not expose reel plays for other accounts.
                    "views": None,
                    "thumbnail_url": media.get("thumbnail_url") or media.get("media_url") or "",
                    "permalink": media.get("permalink", ""),
                    "posted_at": media.get("timestamp"),
                }
            )
        avg_likes, avg_comments, avg_views = summarize_posts(posts)
        return ProfileData(
            username=data.get("username", handle),
            name=data.get("name") or "",
            bio=data.get("biography") or "",
            profile_pic_url=data.get("profile_picture_url") or "",
            followers=data.get("followers_count"),
            following=data.get("follows_count"),
            posts_count=data.get("media_count"),
            avg_likes=avg_likes,
            avg_comments=avg_comments,
            avg_reel_views=avg_views,
            recent_posts=posts,
        )

    def verify(self):
        """Check the token works; returns the connected account's username."""
        url = f"{self.BASE_URL}/{self.version}/{self.ig_user_id}"
        try:
            resp = requests.get(
                url, params={"fields": "username", "access_token": self.access_token}, timeout=self.timeout
            )
        except requests.RequestException as exc:
            raise InstagramError("Could not reach Instagram.") from exc
        if resp.status_code != 200:
            raise AuthError("Instagram rejected the token or IG user id.")
        return resp.json().get("username")


# ----------------------------------------------------------------------
# Mock client
# ----------------------------------------------------------------------
CAPTIONS = [
    "Golden hour never misses ✨",
    "New drop, who's grabbing one?",
    "Behind the scenes from today's shoot",
    "Sunday reset routine 🧘",
    "Tried this so you don't have to",
    "Collab announcement coming soon 👀",
    "Weekend in the hills",
    "3 tips I wish I knew earlier",
    "Street food crawl, part 2",
    "Morning workout, no excuses",
    "Unboxing the new launch",
    "Mood for the week",
]


class MockInstagramClient:
    """
    Deterministic-ish fake data: the base profile is seeded from the handle,
    so the same handle always looks like the same creator, and each sync
    drifts the numbers a little so "Sync latest" visibly does something.

    Handles containing "notfound" always fail with ProfileNotFound, and about
    2% of other requests fail with a transient error, so the "Need attention"
    flow can be demoed too.
    """

    failure_rate = 0.02

    def __init__(self, delay=0.03):
        self.delay = delay

    @staticmethod
    def _rng(handle):
        seed = int(hashlib.sha256(handle.encode()).hexdigest()[:12], 16)
        return random.Random(seed)

    def base_followers(self, handle):
        rng = self._rng(handle)
        return int(10 ** rng.uniform(3.7, 6.8))  # ~5K to ~6M, log-distributed

    def fetch_profile(self, handle, current=None):
        if self.delay:
            time.sleep(self.delay)
        if "notfound" in handle:
            raise ProfileNotFound("Profile not found or not a Business/Creator account.")
        if random.random() < self.failure_rate:
            raise InstagramError("Temporary error from Instagram. Will retry on the next sync.")

        rng = self._rng(handle)
        base = (current.followers if current and current.followers else None) or self.base_followers(handle)
        followers = max(500, int(base * random.uniform(0.995, 1.02)))
        return self.build_profile(handle, followers, rng, name=getattr(current, "name", "") or "")

    def build_profile(self, handle, followers, rng=None, name=""):
        rng = rng or self._rng(handle)
        # Smaller accounts tend to have higher engagement.
        if followers < 100_000:
            er = rng.uniform(2.5, 7.0)
        elif followers < 1_000_000:
            er = rng.uniform(1.4, 4.0)
        else:
            er = rng.uniform(0.6, 2.4)
        er *= random.uniform(0.92, 1.08)

        now = timezone.now()
        posts = []
        for i in range(9):
            is_reel = i % 3 != 2
            interactions = followers * er / 100 * random.uniform(0.6, 1.5)
            likes = int(interactions * 0.94)
            comments = max(1, int(interactions * 0.06))
            posts.append(
                {
                    "id": f"mock_{handle}_{i}",
                    "type": "reel" if is_reel else "image",
                    "caption": CAPTIONS[(i + len(handle)) % len(CAPTIONS)],
                    "likes": likes,
                    "comments": comments,
                    "views": int(followers * random.uniform(0.25, 1.8)) if is_reel else None,
                    "thumbnail_url": f"https://picsum.photos/seed/{handle}{i}/400/400",
                    "permalink": f"https://www.instagram.com/{handle}/",
                    "posted_at": (now - timedelta(days=i * 3 + rng.randint(0, 2))).isoformat(),
                }
            )
        avg_likes, avg_comments, avg_views = summarize_posts(posts)
        display = name or handle.replace("_", " ").replace(".", " ").title()
        return ProfileData(
            username=handle,
            name=display,
            bio=f"{display} | Creator | Collabs via email",
            profile_pic_url=f"https://i.pravatar.cc/240?u={handle}",
            followers=followers,
            following=rng.randint(150, 1800),
            posts_count=rng.randint(120, 2400),
            avg_likes=avg_likes,
            avg_comments=avg_comments,
            avg_reel_views=avg_views,
            recent_posts=posts,
        )

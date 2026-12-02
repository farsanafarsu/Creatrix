from rest_framework.test import APITestCase

from apps.accounts.models import User, WorkspaceMember
from apps.accounts.services import create_user_with_workspace
from apps.influencers.models import Influencer, Tag


class SettingsAndReportsTests(APITestCase):
    def setUp(self):
        self.owner, self.ws = create_user_with_workspace(email="o@a.com", password="Str0ng!Pass", workspace_name="Agency")
        self.other, self.other_ws = create_user_with_workspace(email="x@b.com", password="Str0ng!Pass", workspace_name="Other")
        self.member_user = User.objects.create_user(email="m@a.com", password="Str0ng!Pass")
        self.client.force_authenticate(self.owner)

    def test_report_is_scoped_and_aggregates(self):
        Influencer.objects.create(workspace=self.ws, handle="a", followers=50_000, avg_likes=2_000, avg_comments=0, categories=["food"], location="Pune, India", rate_reel=10_000)
        Influencer.objects.create(workspace=self.ws, handle="b", followers=2_000_000, categories=["food", "travel"], location="Pune, India")
        Influencer.objects.create(workspace=self.other_ws, handle="c", followers=90_000, categories=["tech"])
        data = self.client.get("/api/reports/").data
        self.assertEqual(data["summary"]["total"], 2)
        self.assertEqual(data["summary"]["reach"], 2_050_000)
        self.assertEqual(data["summary"]["median_reel_rate"], 10_000)
        tiers = {t["tier"]: t["count"] for t in data["by_tier"]}
        self.assertEqual((tiers["micro"], tiers["mega"], tiers["macro"]), (1, 1, 0))
        self.assertEqual(data["by_category"][0], {"category": "food", "label": "Food", "count": 2, "avg_engagement": 4.0})
        self.assertEqual(data["top_cities"], [{"city": "Pune", "count": 2}])
        self.assertNotIn("tech", [c["category"] for c in data["by_category"]])

    def test_member_management_rules(self):
        res = self.client.post("/api/workspace/members/", {"email": "nobody@a.com"}, format="json")
        self.assertEqual(res.status_code, 400)  # must already have an account
        res = self.client.post("/api/workspace/members/", {"email": "m@a.com", "role": "member"}, format="json")
        self.assertEqual(res.status_code, 201)
        member_id = res.data["id"]
        owner_id = str(WorkspaceMember.objects.get(workspace=self.ws, user=self.owner).pk)

        self.assertEqual(self.client.patch(f"/api/workspace/members/{member_id}/", {"role": "admin"}, format="json").data["role"], "admin")
        self.assertEqual(self.client.delete(f"/api/workspace/members/{owner_id}/").status_code, 403)

        # Members can't manage the team or rename the workspace.
        self.client.patch(f"/api/workspace/members/{member_id}/", {"role": "member"}, format="json")
        self.client.force_authenticate(self.member_user)
        self.assertEqual(self.client.get("/api/workspace/members/").status_code, 200)
        self.assertEqual(self.client.post("/api/workspace/members/", {"email": "x@b.com"}, format="json").status_code, 403)
        self.assertEqual(self.client.patch("/api/workspace/", {"name": "Hacked"}, format="json").status_code, 403)

        # Member ids from another workspace are invisible.
        self.client.force_authenticate(self.owner)
        foreign = str(WorkspaceMember.objects.get(workspace=self.other_ws).pk)
        self.assertEqual(self.client.delete(f"/api/workspace/members/{foreign}/").status_code, 404)

    def test_rename_workspace_and_profile_and_password(self):
        self.assertEqual(self.client.patch("/api/workspace/", {"name": "Renamed"}, format="json").data["name"], "Renamed")
        self.assertEqual(self.client.patch("/api/auth/me/", {"full_name": "Owner Name"}, format="json").data["full_name"], "Owner Name")
        bad = self.client.post("/api/auth/password/", {"current_password": "nope", "new_password": "N3w!Passw0rd"}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = self.client.post("/api/auth/password/", {"current_password": "Str0ng!Pass", "new_password": "N3w!Passw0rd"}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.owner.refresh_from_db()
        self.assertTrue(self.owner.check_password("N3w!Passw0rd"))

    def test_tag_rename_and_delete_update_influencers(self):
        inf = Influencer.objects.create(workspace=self.ws, handle="t", tags=["old", "keep"])
        tag = Tag.objects.create(workspace=self.ws, name="old")
        Tag.objects.create(workspace=self.ws, name="keep")
        listed = {t["name"]: t["usage"] for t in self.client.get("/api/tags/").data}
        self.assertEqual(listed["old"], 1)

        self.client.patch(f"/api/tags/{tag.pk}/", {"name": "New"}, format="json")
        inf.refresh_from_db()
        self.assertEqual(sorted(inf.tags), ["keep", "new"])

        self.client.delete(f"/api/tags/{tag.pk}/")
        inf.refresh_from_db()
        self.assertEqual(inf.tags, ["keep"])

from django.core.cache import cache
from rest_framework.test import APITestCase

from .models import User, Workspace, WorkspaceMember


class AuthTests(APITestCase):
    def setUp(self):
        cache.clear()  # reset throttle counters between tests

    def register(self, **overrides):
        payload = {
            "full_name": "Asha Rao",
            "email": "asha@agency.in",
            "password": "Str0ng!Pass",
            "workspace_name": "Bright Agency",
            **overrides,
        }
        return self.client.post("/api/auth/register/", payload, format="json")

    def test_register_creates_user_workspace_and_owner_membership(self):
        res = self.register()
        self.assertEqual(res.status_code, 201, res.data)
        self.assertIn("access", res.data["tokens"])
        user = User.objects.get(email="asha@agency.in")
        self.assertNotEqual(user.password, "Str0ng!Pass")  # hashed
        self.assertTrue(user.check_password("Str0ng!Pass"))
        ws = Workspace.objects.get(owner=user)
        self.assertEqual(ws.name, "Bright Agency")
        self.assertEqual(WorkspaceMember.objects.get(user=user).role, "owner")
        self.assertEqual(res.data["user"]["workspaces"][0]["name"], "Bright Agency")

    def test_register_rejects_duplicate_email_and_weak_password(self):
        self.register()
        res = self.register()
        self.assertEqual(res.status_code, 400)
        self.assertIn("email", res.data["errors"])
        res = self.register(email="new@agency.in", password="12345678")
        self.assertEqual(res.status_code, 400)

    def test_login_me_and_refresh(self):
        self.register()
        bad = self.client.post("/api/auth/login/", {"email": "asha@agency.in", "password": "nope"}, format="json")
        self.assertEqual(bad.status_code, 400)

        res = self.client.post(
            "/api/auth/login/", {"email": "ASHA@agency.in", "password": "Str0ng!Pass"}, format="json"
        )
        self.assertEqual(res.status_code, 200, res.data)
        tokens = res.data["tokens"]

        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["email"], "asha@agency.in")

        self.client.credentials()
        ref = self.client.post("/api/auth/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(ref.status_code, 200)
        self.assertIn("access", ref.data)

    def test_login_is_rate_limited(self):
        for _ in range(10):
            self.client.post("/api/auth/login/", {"email": "x@y.com", "password": "wrong"}, format="json")
        res = self.client.post("/api/auth/login/", {"email": "x@y.com", "password": "wrong"}, format="json")
        self.assertEqual(res.status_code, 429)

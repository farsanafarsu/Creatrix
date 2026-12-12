from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APITestCase

from apps.accounts.services import create_user_with_workspace
from apps.campaigns.models import Campaign
from config.tiers import TIER_CONFIG

from .csv_io import parse_count, suggest_mapping
from .models import Influencer
from .locations import places_in
from .tiers import calculate_tier

NANO_ON = {**TIER_CONFIG, "ENABLE_NANO": True}
NANO_OFF = {**TIER_CONFIG, "ENABLE_NANO": False}


class TierCalculationTests(SimpleTestCase):
    def test_boundaries(self):
        self.assertIsNone(calculate_tier(None))
        self.assertEqual(calculate_tier(9_999), "nano")
        self.assertEqual(calculate_tier(10_000), "micro")
        self.assertEqual(calculate_tier(99_999), "micro")
        self.assertEqual(calculate_tier(100_000), "macro")
        self.assertEqual(calculate_tier(999_999), "macro")
        self.assertEqual(calculate_tier(1_000_000), "mega")
        self.assertEqual(calculate_tier(250_000_000), "mega")

    def test_nano_behind_setting(self):
        self.assertIsNone(calculate_tier(4_000, NANO_OFF))
        self.assertEqual(calculate_tier(4_000, NANO_ON), "nano")
        self.assertEqual(calculate_tier(0, NANO_ON), "nano")
        self.assertEqual(calculate_tier(10_000, NANO_ON), "micro")
        with override_settings(TIER_CONFIG=NANO_ON):
            self.assertEqual(calculate_tier(9_000), "nano")

    def test_count_parsing_for_csv(self):
        self.assertEqual(parse_count("12,500"), 12_500)
        self.assertEqual(parse_count("1.2M"), 1_200_000)
        self.assertEqual(parse_count("85k"), 85_000)
        self.assertEqual(parse_count("2 lakh"), 200_000)
        self.assertIsNone(parse_count(""))
        with self.assertRaises(ValueError):
            parse_count("lots")

    def test_mapping_suggestion(self):
        mapping = suggest_mapping(["Instagram Handle", "Full Name", "Followers", "City", "Reel Rate", "Junk"])
        self.assertEqual(mapping["handle"], "Instagram Handle")
        self.assertEqual(mapping["name"], "Full Name")
        self.assertEqual(mapping["location"], "City")
        self.assertEqual(mapping["rate_reel"], "Reel Rate")
        self.assertIsNone(mapping["email"])


class ModelRulesTests(APITestCase):
    def setUp(self):
        _, self.ws = create_user_with_workspace(email="a@a.com", password="Str0ng!Pass", workspace_name="A")

    def test_tier_engagement_and_attention_recomputed_on_save(self):
        inf = Influencer.objects.create(
            workspace=self.ws, handle="@Some.One", followers=50_000, avg_likes=1_900, avg_comments=100,
            categories=["food"], is_ugc=True,
        )
        self.assertEqual(inf.handle, "some.one")
        self.assertEqual(inf.tier, "micro")
        self.assertTrue(inf.is_ugc)  # UGC flag coexists with the tier
        self.assertEqual(inf.engagement_rate, 4.0)  # (1900 + 100) / 50000 * 100
        self.assertFalse(inf.needs_attention)

        inf.followers = 1_500_000
        inf.categories = []
        inf.save()
        self.assertEqual(inf.tier, "mega")
        self.assertTrue(inf.needs_attention)
        self.assertIn("Missing category", inf.attention_reason)


class WorkspaceScopingTests(APITestCase):
    """Users must never see or touch another workspace's data."""

    def setUp(self):
        self.user_a, self.ws_a = create_user_with_workspace(email="a@a.com", password="Str0ng!Pass", workspace_name="A")
        self.user_b, self.ws_b = create_user_with_workspace(email="b@b.com", password="Str0ng!Pass", workspace_name="B")
        self.inf_a = Influencer.objects.create(workspace=self.ws_a, handle="alpha", followers=20_000, categories=["tech"])
        self.inf_b = Influencer.objects.create(workspace=self.ws_b, handle="bravo", followers=20_000, categories=["tech"])
        self.campaign_b = Campaign.objects.create(workspace=self.ws_b, name="B launch")
        self.client.force_authenticate(self.user_a)

    def test_list_and_stats_only_show_own_workspace(self):
        res = self.client.get("/api/influencers/")
        self.assertEqual([r["handle"] for r in res.data["results"]], ["alpha"])
        self.assertEqual(self.client.get("/api/influencers/stats/").data["total"], 1)
        self.assertEqual(self.client.get("/api/campaigns/").data["count"], 0)

    def test_cannot_read_update_or_delete_other_workspace_records(self):
        url = f"/api/influencers/{self.inf_b.pk}/"
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.patch(url, {"name": "x"}, format="json").status_code, 404)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.assertEqual(self.client.get(f"/api/campaigns/{self.campaign_b.pk}/").status_code, 404)
        self.assertTrue(Influencer.objects.filter(pk=self.inf_b.pk).exists())

    def test_bulk_actions_ignore_foreign_ids(self):
        res = self.client.post(
            "/api/influencers/bulk/", {"action": "delete", "ids": [str(self.inf_b.pk)]}, format="json"
        )
        self.assertEqual(res.data["deleted"], 0)
        self.assertTrue(Influencer.objects.filter(pk=self.inf_b.pk).exists())

        res = self.client.post(
            "/api/influencers/bulk/",
            {"action": "add_to_campaign", "ids": [str(self.inf_a.pk)], "campaign_id": str(self.campaign_b.pk)},
            format="json",
        )
        self.assertEqual(res.status_code, 404)

    def test_workspace_header_requires_membership(self):
        res = self.client.get("/api/influencers/", HTTP_X_WORKSPACE_ID=str(self.ws_b.pk))
        self.assertEqual(res.status_code, 403)
        res = self.client.get("/api/influencers/", HTTP_X_WORKSPACE_ID=str(self.ws_a.pk))
        self.assertEqual(res.status_code, 200)

    def test_same_handle_allowed_in_different_workspaces(self):
        res = self.client.post("/api/influencers/", {"handle": "bravo", "followers": 5000}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        res = self.client.post("/api/influencers/", {"handle": "bravo"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_filters_and_size_filter(self):
        Influencer.objects.create(workspace=self.ws_a, handle="bigone", followers=2_000_000, categories=["travel"])
        Influencer.objects.create(workspace=self.ws_a, handle="ugcmaker", followers=3_000, is_ugc=True)
        self.assertEqual(self.client.get("/api/influencers/?size=mega").data["count"], 1)
        self.assertEqual(self.client.get("/api/influencers/?size=micro").data["count"], 1)
        self.assertEqual(self.client.get("/api/influencers/?size=ugc").data["count"], 1)
        self.assertEqual(self.client.get("/api/influencers/?category=travel").data["count"], 1)
        self.assertEqual(self.client.get("/api/influencers/?search=big").data["count"], 1)

    def test_ugc_combines_with_size(self):
        Influencer.objects.create(workspace=self.ws_a, handle="smallugc", followers=3_000, is_ugc=True)
        Influencer.objects.create(workspace=self.ws_a, handle="bigugc", followers=30_000, is_ugc=True)
        self.assertEqual(self.client.get("/api/influencers/?ugc=1").data["count"], 2)
        res = self.client.get("/api/influencers/?ugc=1&size=nano")
        self.assertEqual([r["handle"] for r in res.data["results"]], ["smallugc"])

    def test_location_filter_groups_spellings_and_stays_in_workspace(self):
        for handle, location in [("one", "BANGALORE"), ("two", "Bengaluru , Kochi"), ("three", "Chennai Kochi"), ("four", "")]:
            Influencer.objects.create(workspace=self.ws_a, handle=handle, followers=20_000, location=location)
        Influencer.objects.create(workspace=self.ws_b, handle="other", followers=20_000, location="Kochi")
        options = {o["value"]: o["count"] for o in self.client.get("/api/influencers/meta/").data["locations"]}
        self.assertEqual(options, {"Bangalore": 2, "Kochi": 2, "Chennai": 1})
        res = self.client.get("/api/influencers/?location=Bangalore")
        self.assertEqual({r["handle"] for r in res.data["results"]}, {"one", "two"})
        self.assertEqual(self.client.get("/api/influencers/?location=Paris").data["count"], 0)

    def test_places_in_messy_text(self):
        self.assertEqual(places_in("Thrissur,Kochi, Banglore"), ["Thrissur", "Kochi", "Bangalore"])
        self.assertEqual(places_in("ᴄᴏᴏʀɢ , ᴋᴏᴄʜɪ"), ["Coorg", "Kochi"])
        self.assertEqual(places_in("del | blr"), ["Delhi", "Bangalore"])
        self.assertEqual(places_in("Pune 📍, India"), ["Pune"])
        self.assertEqual(places_in("someone@mail.com"), [])
        self.assertEqual(places_in("ottapalam"), ["Ottapalam"])

    def test_csv_import_upserts_into_own_workspace(self):
        csv_text = "Handle,Name,Followers,Category,Reel Rate,Email\n@bravo,Bravo A,1.2M,fashion,50000,b@x.com\nalpha,,15k,,,\n,missing,10,,,\n"
        upload = SimpleUploadedFile("list.csv", csv_text.encode(), content_type="text/csv")
        mapping = '{"handle":"Handle","name":"Name","followers":"Followers","categories":"Category","rate_reel":"Reel Rate","email":"Email"}'
        res = self.client.post("/api/influencers/import/", {"file": upload, "mapping": mapping}, format="multipart")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual((res.data["created"], res.data["updated"], res.data["error_count"]), (1, 1, 1))
        imported = Influencer.objects.get(workspace=self.ws_a, handle="bravo")
        self.assertEqual(imported.tier, "mega")
        self.assertEqual(imported.rate_reel, 50_000)
        # Workspace B's @bravo is untouched.
        self.assertEqual(Influencer.objects.get(pk=self.inf_b.pk).followers, 20_000)
        # Blank cells never wipe existing data.
        self.assertEqual(Influencer.objects.get(pk=self.inf_a.pk).categories, ["tech"])

    def test_csv_export(self):
        res = self.client.get("/api/influencers/export/")
        lines = b"".join(res.streaming_content if res.streaming else [res.content]).decode().splitlines()
        self.assertEqual(len(lines), 2)
        self.assertTrue(lines[1].startswith("alpha"))


class SyncTests(APITestCase):
    def test_mock_sync_updates_metrics_and_flags_missing_profiles(self):
        from apps.instagram.instagram_service import MockInstagramClient
        from apps.instagram.models import InstagramConnection, SyncLog
        from apps.instagram.sync import create_log, run_sync

        _, ws = create_user_with_workspace(email="s@s.com", password="Str0ng!Pass", workspace_name="S")
        InstagramConnection.objects.create(workspace=ws, username="agency")
        Influencer.objects.create(workspace=ws, handle="fresh.face", categories=["food"])
        Influencer.objects.create(workspace=ws, handle="gone.notfound", followers=40_000, categories=["food"])

        MockInstagramClient.failure_rate = 0  # deterministic for the test
        log = run_sync(create_log(ws, SyncLog.Trigger.COMMAND))
        self.assertEqual((log.total, log.succeeded, log.failed), (2, 1, 1))
        self.assertEqual(log.status, "partial")

        fresh = Influencer.objects.get(workspace=ws, handle="fresh.face")
        self.assertEqual(fresh.sync_status, "success")
        self.assertIsNotNone(fresh.followers)
        self.assertIsNotNone(fresh.last_synced_at)
        self.assertEqual(len(fresh.recent_posts), 9)
        gone = Influencer.objects.get(workspace=ws, handle="gone.notfound")
        self.assertEqual(gone.sync_status, "not_found")
        self.assertTrue(gone.needs_attention)
        self.assertIn("Profile not found", gone.attention_reason)



class LynkLeadImportTests(APITestCase):
    HEADER = "Instagram,Name on Instagram,Name,Followers,Following,Posts,Engagement %,Avg likes,Avg comments,Avg reel views,Posts a week,Last post,Top hashtags,Mentions,Category,City,State,Country,Email,Phone,Gender,Language,Post price,Reel price,Story price,Tags,Notes,Bio,Website,Status,Last synced\n"

    def setUp(self):
        _, self.ws = create_user_with_workspace(email="l@l.com", password="Str0ng!Pass", workspace_name="L")

    def run_import(self, body):
        import io as _io

        from .lynklead import import_file

        return import_file(self.ws, _io.StringIO(self.HEADER + body))

    def test_maps_every_column_and_is_idempotent(self):
        row = ('ana.k,Ana K,Ana,150000,300,800,3.1,4500,150,90000,2.5,2026-11-20 10:30,"travel, goa",brandx,'
               '"Fashion model, Nutritionist, ugc",kochi,,,ana@mail.com,"\'+91 98470 00000",Female,"Malayalam, English",'
               '20000,,,"diwali, 𝐏𝐫𝐞𝐦𝐢𝐮𝐦",Reel 30k,Hi there,https://ana.in,active,2026-11-30 20:01\n'
               'gone.page,,Gone,12000,1,1,,,,,,,,,,,,,bad@mail,,,,,,,,,,,not_found,\n')
        self.assertEqual(self.run_import(row), {"created": 2, "updated": 0, "errors": []})
        self.assertEqual(self.run_import(row)["updated"], 2)  # re-run updates, no duplicates
        self.assertEqual(Influencer.objects.filter(workspace=self.ws).count(), 2)

        ana = Influencer.objects.get(workspace=self.ws, handle="ana.k")
        self.assertEqual((ana.tier, ana.source, ana.is_ugc), ("macro", "lynklead", True))
        self.assertEqual(ana.categories, ["fashion", "model", "fitness"])
        self.assertIn("fashion model", ana.tags)
        self.assertIn("premium", ana.tags)  # stylized unicode normalized
        self.assertEqual((ana.phone, ana.location, ana.rate_post), ("+91 98470 00000", "Kochi", 20000))
        self.assertEqual(ana.languages, ["malayalam", "english"])
        self.assertEqual(ana.engagement_rate, 3.1)  # (4500 + 150) / 150000 * 100
        self.assertEqual(ana.sync_status, "success")

        gone = Influencer.objects.get(workspace=self.ws, handle="gone.page")
        self.assertEqual(gone.sync_status, "not_found")
        self.assertTrue(gone.needs_attention)
        self.assertEqual(gone.email, "")
        self.assertIn("bad@mail", gone.notes)  # invalid email kept, not lost

    def test_demo_sync_never_overwrites_imported_data(self):
        from apps.instagram.instagram_service import MockInstagramClient
        from apps.instagram.models import InstagramConnection
        from apps.instagram.sync import create_log, run_sync

        self.run_import("real.one,,Real,250000,1,1,,,,,,,,,fashion,,,,,,,,,,,,,,,active,2026-11-30 20:01\n")
        Influencer.objects.create(workspace=self.ws, handle="manual.one", categories=["food"])
        InstagramConnection.objects.create(workspace=self.ws, username="agency")  # no token = demo mode
        MockInstagramClient.failure_rate = 0
        log = run_sync(create_log(self.ws, "command"))
        self.assertEqual(log.total, 1)  # only the manual record
        self.assertIn("1 imported profiles skipped", log.message)
        self.assertEqual(Influencer.objects.get(workspace=self.ws, handle="real.one").followers, 250000)


class SerializerShapeTests(APITestCase):
    def test_array_fields_serialize_as_lists(self):
        user, ws = create_user_with_workspace(email="s@s.com", password="Str0ng!Pass", workspace_name="S")
        inf = Influencer.objects.create(workspace=ws, handle="arr", top_hashtags=["a"], mentions=["b"], languages=["c"])
        self.client.force_authenticate(user)
        data = self.client.get(f"/api/influencers/{inf.pk}/").data
        for key in ("top_hashtags", "mentions", "languages", "categories", "tags"):
            self.assertIsInstance(data[key], list, key)

from django.test import override_settings
from rest_framework.test import APITestCase


class CronEndpointTests(APITestCase):
    def test_disabled_without_secret_and_rejects_wrong_secret(self):
        self.assertEqual(self.client.post("/api/instagram/cron/").status_code, 404)
        with override_settings(CRON_SECRET="s3cret-value"):
            self.assertEqual(self.client.post("/api/instagram/cron/", HTTP_X_CRON_SECRET="nope").status_code, 404)
            self.assertEqual(self.client.post("/api/instagram/cron/", HTTP_X_CRON_SECRET="s3cret-value").status_code, 202)

"""Nano is now on by default: give existing creators under 10K followers their tier."""

from django.conf import settings
from django.db import migrations


def set_nano(apps, schema_editor):
    if settings.TIER_CONFIG["ENABLE_NANO"]:
        apps.get_model("influencers", "Influencer").objects.filter(
            tier__isnull=True, followers__gte=0, followers__lt=10_000
        ).update(tier="nano")


class Migration(migrations.Migration):
    dependencies = [("influencers", "0003_profile_details_and_source")]
    operations = [migrations.RunPython(set_nano, migrations.RunPython.noop)]

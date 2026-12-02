"""
MongoDB text index for influencer search (handle, name, location, tags).
Django's Index class has no text type, so we create it with pymongo.
"""

from django.db import migrations

INDEX_NAME = "inf_text_search_idx"


def create_text_index(apps, schema_editor):
    collection = schema_editor.connection.get_collection("influencers")
    collection.create_index(
        [("handle", "text"), ("name", "text"), ("location", "text"), ("tags", "text"), ("bio", "text")],
        name=INDEX_NAME,
        weights={"handle": 10, "name": 8, "tags": 5, "location": 3, "bio": 1},
        default_language="none",
    )


def drop_text_index(apps, schema_editor):
    collection = schema_editor.connection.get_collection("influencers")
    if INDEX_NAME in collection.index_information():
        collection.drop_index(INDEX_NAME)


class Migration(migrations.Migration):
    dependencies = [("influencers", "0001_initial")]
    operations = [migrations.RunPython(create_text_index, drop_text_index)]

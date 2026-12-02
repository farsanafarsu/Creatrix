"""
DRF helpers for MongoDB ObjectIds.

ObjectIdAutoField subclasses AutoField, which DRF would render as an integer.
MongoModelSerializer maps it to a string field instead, and ObjectIdJSONRenderer
makes sure any stray ObjectId in a response is rendered as a string.
"""

from bson import ObjectId
from django_mongodb_backend.fields import ArrayField, ObjectIdAutoField
from rest_framework import serializers
from rest_framework.renderers import JSONRenderer
from rest_framework.utils.encoders import JSONEncoder


class ObjectIdJSONEncoder(JSONEncoder):
    def default(self, obj):
        if isinstance(obj, ObjectId):
            return str(obj)
        return super().default(obj)


class ObjectIdJSONRenderer(JSONRenderer):
    encoder_class = ObjectIdJSONEncoder


class ObjectIdField(serializers.CharField):
    """Read an ObjectId as a 24 character hex string."""

    def to_representation(self, value):
        return str(value)


class MongoModelSerializer(serializers.ModelSerializer):
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        ObjectIdAutoField: ObjectIdField,
    }

    def build_standard_field(self, field_name, model_field):
        # DRF doesn't know django-mongodb-backend's ArrayField and would fall
        # back to ModelField (a JSON *string*). Serialize it as a real list.
        if isinstance(model_field, ArrayField):
            kwargs = {"child": serializers.CharField(allow_blank=True), "required": False}
            if not model_field.editable:
                kwargs["read_only"] = True
            return serializers.ListField, kwargs
        return super().build_standard_field(field_name, model_field)


def is_valid_object_id(value):
    return ObjectId.is_valid(str(value))

"""
Uniform error responses:

    {"detail": "Human readable message", "errors": {"field": ["msg"]}}
"""

from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None

    data = response.data
    if isinstance(data, dict) and "detail" in data and len(data) == 1:
        body = {"detail": str(data["detail"])}
    elif isinstance(data, dict):
        # Field validation errors.
        non_field = data.get("non_field_errors")
        body = {
            "detail": str(non_field[0]) if non_field else "Please fix the highlighted fields.",
            "errors": data,
        }
    elif isinstance(data, list):
        body = {"detail": str(data[0]) if data else "Invalid request.", "errors": data}
    else:
        body = {"detail": str(data)}

    response.data = body
    return response

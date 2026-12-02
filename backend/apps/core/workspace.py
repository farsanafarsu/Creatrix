"""
Workspace scoping.

Every API request acts inside exactly one workspace. The frontend sends the
active workspace in the `X-Workspace-ID` header; when it is missing we use the
user's oldest membership. A user can never reach a workspace they are not a
member of, and every scoped queryset filters on that workspace.
"""

from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import BasePermission

from apps.core.serializers import is_valid_object_id

HEADER = "HTTP_X_WORKSPACE_ID"


def get_membership(request):
    """Return the WorkspaceMember for this request (cached on the request)."""
    if hasattr(request, "_creatrix_membership"):
        return request._creatrix_membership

    from apps.accounts.models import WorkspaceMember

    user = request.user
    if not user or not user.is_authenticated:
        raise PermissionDenied("Authentication required.")

    members = WorkspaceMember.objects.filter(user=user).select_related("workspace")
    workspace_id = request.META.get(HEADER)
    if workspace_id:
        if not is_valid_object_id(workspace_id):
            raise PermissionDenied("Invalid workspace.")
        membership = members.filter(workspace_id=workspace_id).first()
        if membership is None:
            raise PermissionDenied("You are not a member of this workspace.")
    else:
        membership = members.order_by("created_at").first()
        if membership is None:
            raise NotFound("You don't belong to any workspace yet.")

    request._creatrix_membership = membership
    return membership


def get_workspace(request):
    return get_membership(request).workspace


class IsWorkspaceMember(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and get_membership(request))


class IsWorkspaceAdmin(BasePermission):
    """Owners and admins only (used for destructive / settings actions)."""

    def has_permission(self, request, view):
        return get_membership(request).role in ("owner", "admin")


class WorkspaceScopedMixin:
    """
    Mixin for DRF views. Subclasses set `model`; the queryset is always
    filtered to the current workspace and new objects are created inside it.
    """

    model = None
    permission_classes = [IsWorkspaceMember]

    @property
    def workspace(self):
        return get_workspace(self.request)

    def get_queryset(self):
        return self.model.objects.filter(workspace=self.workspace)

    def perform_create(self, serializer):
        serializer.save(workspace=self.workspace)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["workspace"] = self.workspace
        return context

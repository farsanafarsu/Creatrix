"""
Settings endpoints:

  GET/PATCH   /api/workspace/                 current workspace (rename: owner/admin)
  GET/POST    /api/workspace/members/         list / add an existing user by email (owner/admin)
  PATCH/DELETE /api/workspace/members/{id}/   change role / remove (owner/admin)
  PATCH       /api/auth/me/                   update your name   (see MeView)
  POST        /api/auth/password/             change your password
"""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.core.serializers import is_valid_object_id
from apps.core.workspace import IsWorkspaceMember, get_membership

from .models import User, WorkspaceMember


def require_admin(request):
    membership = get_membership(request)
    if membership.role not in (WorkspaceMember.ROLE_OWNER, WorkspaceMember.ROLE_ADMIN):
        raise PermissionDenied("Only workspace owners and admins can do this.")
    return membership


def member_data(m):
    return {
        "id": str(m.pk),
        "user_id": str(m.user_id),
        "email": m.user.email,
        "full_name": m.user.full_name,
        "role": m.role,
        "joined_at": m.created_at,
    }


class WorkspaceView(APIView):
    permission_classes = [IsWorkspaceMember]

    def get(self, request):
        m = get_membership(request)
        ws = m.workspace
        return Response(
            {
                "id": str(ws.pk), "name": ws.name, "slug": ws.slug, "created_at": ws.created_at,
                "role": m.role, "member_count": WorkspaceMember.objects.filter(workspace=ws).count(),
            }
        )

    def patch(self, request):
        ws = require_admin(request).workspace
        name = str(request.data.get("name", "")).strip()
        if len(name) < 2:
            raise ValidationError({"name": ["Workspace name must be at least 2 characters."]})
        ws.name = name[:120]
        ws.save(update_fields=["name"])
        return self.get(request)


class AddMemberSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=[WorkspaceMember.ROLE_ADMIN, WorkspaceMember.ROLE_MEMBER], default="member")


class MembersView(APIView):
    permission_classes = [IsWorkspaceMember]

    def get(self, request):
        ws = get_membership(request).workspace
        members = WorkspaceMember.objects.filter(workspace=ws).select_related("user").order_by("created_at")
        return Response([member_data(m) for m in members])

    def post(self, request):
        ws = require_admin(request).workspace
        serializer = AddMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower().strip()
        user = User.objects.filter(email=email).first()
        if user is None:
            raise ValidationError({"email": ["No CREATRIX account uses this email yet. Ask them to sign up first, then add them here."]})
        if WorkspaceMember.objects.filter(workspace=ws, user=user).exists():
            raise ValidationError({"email": ["This person is already a member."]})
        m = WorkspaceMember.objects.create(workspace=ws, user=user, role=serializer.validated_data["role"])
        return Response(member_data(m), status=status.HTTP_201_CREATED)


class MemberDetailView(APIView):
    permission_classes = [IsWorkspaceMember]

    def _get(self, request, member_id):
        me = require_admin(request)
        if not is_valid_object_id(member_id):
            raise NotFound("Member not found.")
        m = WorkspaceMember.objects.filter(workspace=me.workspace, pk=member_id).select_related("user").first()
        if m is None:
            raise NotFound("Member not found.")
        if m.role == WorkspaceMember.ROLE_OWNER:
            raise PermissionDenied("The workspace owner can't be changed or removed.")
        if m.pk == me.pk:
            raise PermissionDenied("You can't change your own role.")
        return m

    def patch(self, request, member_id):
        m = self._get(request, member_id)
        role = request.data.get("role")
        if role not in (WorkspaceMember.ROLE_ADMIN, WorkspaceMember.ROLE_MEMBER):
            raise ValidationError({"role": ["Role must be admin or member."]})
        m.role = role
        m.save(update_fields=["role"])
        return Response(member_data(m))

    def delete(self, request, member_id):
        self._get(request, member_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        current = request.data.get("current_password", "")
        new = request.data.get("new_password", "")
        if not request.user.check_password(current):
            raise ValidationError({"current_password": ["Current password is incorrect."]})
        try:
            validate_password(new, request.user)
        except Exception as exc:  # django ValidationError -> DRF field error
            raise ValidationError({"new_password": list(getattr(exc, "messages", [str(exc)]))}) from None
        request.user.set_password(new)
        request.user.save(update_fields=["password"])
        return Response({"detail": "Password updated."})

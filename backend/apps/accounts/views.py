from django.contrib.auth.models import update_last_login
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView

from .models import Workspace, WorkspaceMember
from .serializers import LoginSerializer, RegisterSerializer, UserSerializer, tokens_for
from .services import create_user_with_workspace


class AuthThrottleMixin:
    """Rate limit auth endpoints (AUTH_RATE_LIMIT, default 10/min per IP)."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class RegisterView(AuthThrottleMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user, _workspace = create_user_with_workspace(**serializer.validated_data)
        return Response(
            {"user": UserSerializer(user).data, "tokens": tokens_for(user)},
            status=status.HTTP_201_CREATED,
        )


class LoginView(AuthThrottleMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        update_last_login(None, user)
        return Response({"user": UserSerializer(user).data, "tokens": tokens_for(user)})


class RefreshView(AuthThrottleMixin, TokenRefreshView):
    pass


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        full_name = str(request.data.get("full_name", "")).strip()[:120]
        request.user.full_name = full_name
        request.user.save(update_fields=["full_name"])
        return Response(UserSerializer(request.user).data)


class WorkspaceCreateView(APIView):
    """POST /api/auth/workspaces/ {name}: create another workspace you own."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        name = str(request.data.get("name", "")).strip()
        if len(name) < 2:
            raise ValidationError({"name": ["Workspace name must be at least 2 characters."]})
        workspace = Workspace.objects.create(name=name[:120], slug=Workspace.unique_slug(name), owner=request.user)
        WorkspaceMember.objects.create(workspace=workspace, user=request.user, role=WorkspaceMember.ROLE_OWNER)
        return Response(
            {"id": str(workspace.pk), "name": workspace.name, "slug": workspace.slug, "role": "owner"},
            status=status.HTTP_201_CREATED,
        )

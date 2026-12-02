from rest_framework import status, viewsets
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.serializers import is_valid_object_id
from apps.core.workspace import IsWorkspaceAdmin, IsWorkspaceMember, WorkspaceScopedMixin, get_workspace

from .instagram_service import GraphAPIClient, InstagramError
from .models import InstagramConnection, SyncLog
from .serializers import ConnectionSerializer, ConnectSerializer, SyncLogSerializer
from .sync import NotConnected, SyncAlreadyRunning, running_log, start_background_sync


class ConnectionView(APIView):
    """
    GET    /api/instagram/connection/   current connection (or connected=false)
    POST   /api/instagram/connection/   connect {username, ig_user_id?, access_token?}
    DELETE /api/instagram/connection/   disconnect
    """

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsWorkspaceMember()]
        return [IsWorkspaceMember(), IsWorkspaceAdmin()]

    def get(self, request):
        workspace = get_workspace(request)
        connection = InstagramConnection.objects.filter(workspace=workspace).first()
        running = running_log(workspace)
        return Response(
            {
                "connected": connection is not None,
                "connection": ConnectionSerializer(connection).data if connection else None,
                "running_sync": SyncLogSerializer(running).data if running else None,
            }
        )

    def post(self, request):
        workspace = get_workspace(request)
        serializer = ConnectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if data.get("access_token"):
            try:
                GraphAPIClient(data["ig_user_id"], data["access_token"]).verify()
            except InstagramError as exc:
                raise ValidationError({"access_token": [str(exc)]}) from None

        connection, _ = InstagramConnection.objects.update_or_create(
            workspace=workspace,
            defaults={
                "username": data["username"],
                "ig_user_id": data.get("ig_user_id", ""),
                "access_token": data.get("access_token", ""),
            },
        )
        return Response(
            {"connected": True, "connection": ConnectionSerializer(connection).data, "running_sync": None},
            status=status.HTTP_201_CREATED,
        )

    def delete(self, request):
        InstagramConnection.objects.filter(workspace=get_workspace(request)).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SyncView(APIView):
    """POST /api/instagram/sync/ starts a background sync and returns its log."""

    permission_classes = [IsWorkspaceMember]

    def post(self, request):
        ids = [i for i in request.data.get("influencer_ids", []) if is_valid_object_id(i)] or None
        try:
            log = start_background_sync(get_workspace(request), SyncLog.Trigger.MANUAL, ids)
        except NotConnected as exc:
            raise ValidationError({"detail": str(exc)}) from None
        except SyncAlreadyRunning as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        return Response(SyncLogSerializer(log).data, status=status.HTTP_202_ACCEPTED)


class CronSyncView(APIView):
    """
    POST /api/instagram/cron/  with header  X-Cron-Secret: <CRON_SECRET>

    Starts the daily sync for every connected workspace in the background and
    returns immediately. For hosts without an always-on worker (e.g. Render
    free): schedule this call daily from GitHub Actions or cron-job.org.
    """

    authentication_classes = []
    permission_classes = []

    def post(self, request):
        import hmac
        import threading

        from django.conf import settings
        from django.db import close_old_connections

        from .sync import sync_all_workspaces

        secret = settings.CRON_SECRET
        given = request.headers.get("X-Cron-Secret", "")
        if not secret or not hmac.compare_digest(given, secret):
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        def run():
            close_old_connections()
            try:
                sync_all_workspaces(trigger=SyncLog.Trigger.SCHEDULED)
            finally:
                close_old_connections()

        threading.Thread(target=run, daemon=True).start()
        return Response({"detail": "Daily sync started."}, status=status.HTTP_202_ACCEPTED)


class SyncLogViewSet(WorkspaceScopedMixin, viewsets.ReadOnlyModelViewSet):
    model = SyncLog
    serializer_class = SyncLogSerializer

    def get_object(self):
        if not is_valid_object_id(self.kwargs.get("pk")):
            raise NotFound("Sync log not found.")
        return super().get_object()

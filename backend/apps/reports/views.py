from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.workspace import IsWorkspaceMember, get_workspace

from .services import build_report


class ReportView(APIView):
    """GET /api/reports/ : everything the Reports page draws, for the active workspace."""

    permission_classes = [IsWorkspaceMember]

    def get(self, request):
        return Response(build_report(get_workspace(request)))

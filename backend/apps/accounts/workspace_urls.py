from django.urls import path

from .settings_views import MemberDetailView, MembersView, WorkspaceView

urlpatterns = [
    path("", WorkspaceView.as_view(), name="workspace"),
    path("members/", MembersView.as_view(), name="workspace-members"),
    path("members/<str:member_id>/", MemberDetailView.as_view(), name="workspace-member"),
]

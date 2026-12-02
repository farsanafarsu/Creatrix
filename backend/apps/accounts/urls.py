from django.urls import path

from .settings_views import ChangePasswordView
from .views import LoginView, MeView, RefreshView, RegisterView, WorkspaceCreateView

urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("password/", ChangePasswordView.as_view(), name="auth-password"),
    path("workspaces/", WorkspaceCreateView.as_view(), name="workspace-create"),
]

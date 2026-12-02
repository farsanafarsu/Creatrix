from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def health(_request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/workspace/", include("apps.accounts.workspace_urls")),
    path("api/reports/", include("apps.reports.urls")),
    path("api/", include("apps.influencers.urls")),
    path("api/", include("apps.campaigns.urls")),
    path("api/instagram/", include("apps.instagram.urls")),
]

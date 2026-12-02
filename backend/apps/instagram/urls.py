from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import ConnectionView, CronSyncView, SyncLogViewSet, SyncView

router = DefaultRouter()
router.register("sync-logs", SyncLogViewSet, basename="sync-log")

urlpatterns = [
    path("connection/", ConnectionView.as_view(), name="instagram-connection"),
    path("sync/", SyncView.as_view(), name="instagram-sync"),
    path("cron/", CronSyncView.as_view(), name="instagram-cron"),
    *router.urls,
]

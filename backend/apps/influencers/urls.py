from rest_framework.routers import DefaultRouter

from .views import InfluencerViewSet, TagViewSet

router = DefaultRouter()
router.register("influencers", InfluencerViewSet, basename="influencer")
router.register("tags", TagViewSet, basename="tag")

urlpatterns = router.urls

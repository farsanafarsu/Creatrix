from django.contrib import admin

from .models import User, Workspace, WorkspaceMember


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("email", "full_name", "is_staff", "date_joined")
    search_fields = ("email", "full_name")
    ordering = ("email",)


admin.site.register(Workspace)
admin.site.register(WorkspaceMember)

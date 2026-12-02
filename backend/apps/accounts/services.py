from .models import User, Workspace, WorkspaceMember


def create_user_with_workspace(*, email, password, full_name="", workspace_name):
    """Register flow: create the user, their workspace and owner membership."""
    user = User.objects.create_user(email=email, password=password, full_name=full_name)
    workspace = Workspace.objects.create(
        name=workspace_name, slug=Workspace.unique_slug(workspace_name), owner=user
    )
    WorkspaceMember.objects.create(workspace=workspace, user=user, role=WorkspaceMember.ROLE_OWNER)
    return user, workspace

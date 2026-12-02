"""Dependencies shared by the routers.

`get_task_or_404` is the key nested-resource pattern: every comment route
declares `task: TaskDep`, so FastAPI loads the parent (or returns 404) before
the endpoint body runs. The Node version calls `assertTaskExists` by hand in
each function; here the framework does it.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, Path, Request, status

from app.repositories import Repository
from app.schemas import Task


def get_repository(request: Request) -> Repository:
    return request.app.state.repository


RepoDep = Annotated[Repository, Depends(get_repository)]


def get_task_or_404(
    repo: RepoDep,
    task_id: Annotated[str, Path(description="Task id.")],
) -> Task:
    task = repo.get_task(task_id)
    if task is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No task found for id {task_id}")
    return task


TaskDep = Annotated[Task, Depends(get_task_or_404)]

"""/api/tasks — the parent resource."""

import logging
import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status

from app.deps import RepoDep, TaskDep
from app.filters import apply_list_query
from app.schemas import Task, TaskCreate, TaskList, TaskListQuery, TaskUpdate

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/tasks", tags=["Tasks"])


@router.post("", status_code=status.HTTP_201_CREATED)
def create_task(body: TaskCreate, repo: RepoDep) -> Task:
    now = datetime.now(UTC)
    task = Task(id=str(uuid.uuid4()), created_at=now, updated_at=now, **body.model_dump())
    repo.put_task(task)
    return task


@router.get("")
def list_tasks(repo: RepoDep, query: Annotated[TaskListQuery, Query()]) -> TaskList:
    items = apply_list_query(repo.list_tasks(), query)
    return TaskList(count=len(items), items=items)


@router.get("/{task_id}")
def get_task(task: TaskDep) -> Task:
    return task


@router.patch("/{task_id}")
def update_task(task: TaskDep, body: TaskUpdate, repo: RepoDep) -> Task:
    # exclude_unset: only the fields the client actually sent.
    changes = body.model_dump(exclude_unset=True)
    updated = task.model_copy(update={**changes, "updated_at": datetime.now(UTC)})
    if not repo.put_task(updated, must_exist=True):
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No task found for id {task.id}")
    return updated


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task: TaskDep, repo: RepoDep) -> Response:
    if not repo.delete_task(task.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No task found for id {task.id}")
    # Cascade. Task first: if cleanup fails, the leftover comments are
    # unreachable because every comment route requires the parent to exist.
    try:
        repo.delete_comments_for_task(task.id)
    except Exception:
        logger.exception("Task %s deleted but comment cleanup failed", task.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

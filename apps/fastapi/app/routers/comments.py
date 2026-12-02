"""/api/tasks/{task_id}/comments — the child resource, one level deep.

Every endpoint takes `task: TaskDep`, so a missing parent is a 404 before any
comment code runs. Comments are looked up by (task_id, comment_id), so a real
comment id under the wrong task is also a 404.
"""

import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Response, status

from app.deps import RepoDep, TaskDep
from app.schemas import Comment, CommentCreate, CommentList, CommentUpdate

router = APIRouter(prefix="/tasks/{task_id}/comments", tags=["Comments"])

CommentId = Annotated[str, Path(description="Comment id.")]


def _not_found(task_id: str, comment_id: str) -> HTTPException:
    return HTTPException(
        status.HTTP_404_NOT_FOUND, f"No comment {comment_id} found on task {task_id}"
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_comment(task: TaskDep, body: CommentCreate, repo: RepoDep) -> Comment:
    now = datetime.now(UTC)
    comment = Comment(
        task_id=task.id,
        comment_id=str(uuid.uuid4()),
        created_at=now,
        updated_at=now,
        **body.model_dump(),
    )
    repo.put_comment(comment)
    return comment


@router.get("")
def list_comments(task: TaskDep, repo: RepoDep) -> CommentList:
    items = sorted(repo.list_comments(task.id), key=lambda c: c.created_at)  # oldest first
    return CommentList(count=len(items), items=items)


@router.get("/{comment_id}")
def get_comment(task: TaskDep, comment_id: CommentId, repo: RepoDep) -> Comment:
    comment = repo.get_comment(task.id, comment_id)
    if comment is None:
        raise _not_found(task.id, comment_id)
    return comment


@router.patch("/{comment_id}")
def update_comment(
    task: TaskDep, comment_id: CommentId, body: CommentUpdate, repo: RepoDep
) -> Comment:
    comment = repo.get_comment(task.id, comment_id)
    if comment is None:
        raise _not_found(task.id, comment_id)
    updated = comment.model_copy(update={"body": body.body, "updated_at": datetime.now(UTC)})
    if not repo.put_comment(updated, must_exist=True):
        raise _not_found(task.id, comment_id)
    return updated


@router.delete("/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comment(task: TaskDep, comment_id: CommentId, repo: RepoDep) -> Response:
    if not repo.delete_comment(task.id, comment_id):
        raise _not_found(task.id, comment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

"""The storage contract both backends implement.

The methods are plain `def` (not `async def`) because boto3 is synchronous.
FastAPI runs sync endpoints in a thread pool, so blocking calls are fine there.
"""

from typing import Protocol

from app.schemas import Comment, Task


class Repository(Protocol):
    # Tasks
    def put_task(self, task: Task, *, must_exist: bool = False) -> bool:
        """Insert or replace. With must_exist=True, returns False if it's gone."""
        ...

    def get_task(self, task_id: str) -> Task | None: ...

    def list_tasks(self) -> list[Task]: ...

    def delete_task(self, task_id: str) -> bool:
        """Returns False if the task did not exist."""
        ...

    # Comments (always addressed through their parent task)
    def put_comment(self, comment: Comment, *, must_exist: bool = False) -> bool: ...

    def get_comment(self, task_id: str, comment_id: str) -> Comment | None: ...

    def list_comments(self, task_id: str) -> list[Comment]: ...

    def delete_comment(self, task_id: str, comment_id: str) -> bool: ...

    def delete_comments_for_task(self, task_id: str) -> int:
        """Cascade helper. Returns how many comments were deleted."""
        ...

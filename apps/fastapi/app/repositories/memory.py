"""In-memory backend: dicts guarded by a lock. Used for tests and quick local runs."""

from threading import Lock

from app.schemas import Comment, Task


class InMemoryRepository:
    def __init__(self) -> None:
        self._tasks: dict[str, Task] = {}
        self._comments: dict[str, dict[str, Comment]] = {}  # task_id -> comment_id -> comment
        # Sync endpoints run in a thread pool, so guard shared state.
        self._lock = Lock()

    # Tasks
    def put_task(self, task: Task, *, must_exist: bool = False) -> bool:
        with self._lock:
            if must_exist and task.id not in self._tasks:
                return False
            self._tasks[task.id] = task
            return True

    def get_task(self, task_id: str) -> Task | None:
        return self._tasks.get(task_id)

    def list_tasks(self) -> list[Task]:
        return list(self._tasks.values())

    def delete_task(self, task_id: str) -> bool:
        with self._lock:
            return self._tasks.pop(task_id, None) is not None

    # Comments
    def put_comment(self, comment: Comment, *, must_exist: bool = False) -> bool:
        with self._lock:
            bucket = self._comments.setdefault(comment.task_id, {})
            if must_exist and comment.comment_id not in bucket:
                return False
            bucket[comment.comment_id] = comment
            return True

    def get_comment(self, task_id: str, comment_id: str) -> Comment | None:
        return self._comments.get(task_id, {}).get(comment_id)

    def list_comments(self, task_id: str) -> list[Comment]:
        return list(self._comments.get(task_id, {}).values())

    def delete_comment(self, task_id: str, comment_id: str) -> bool:
        with self._lock:
            return self._comments.get(task_id, {}).pop(comment_id, None) is not None

    def delete_comments_for_task(self, task_id: str) -> int:
        with self._lock:
            return len(self._comments.pop(task_id, {}))

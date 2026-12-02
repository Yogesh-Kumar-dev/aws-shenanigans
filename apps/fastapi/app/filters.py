"""Filtering and sorting for GET /tasks. Mirrors apps/node/lib/tasks-list.ts."""

from collections.abc import Callable
from typing import Any

from app.schemas import Priority, Task, TaskListQuery

PRIORITY_RANK = {Priority.low: 0, Priority.medium: 1, Priority.high: 2}

SORT_KEYS: dict[str, Callable[[Task], Any]] = {
    "createdAt": lambda t: t.created_at,
    "dueDate": lambda t: t.due_date,
    "priority": lambda t: PRIORITY_RANK[t.priority],
    "title": lambda t: t.title,
}


def _matches(task: Task, q: TaskListQuery) -> bool:
    if q.done is not None and task.done != q.done:
        return False
    if q.priority and task.priority != q.priority:
        return False
    if q.q:
        needle = q.q.lower()
        if needle not in task.title.lower() and needle not in task.description.lower():
            return False
    if q.tag and q.tag not in task.tags:
        return False
    if q.due_before and not (task.due_date and task.due_date < q.due_before):
        return False
    if q.due_after and not (task.due_date and task.due_date >= q.due_after):
        return False
    return True


def _sort(tasks: list[Task], sort: str, descending: bool) -> list[Task]:
    key = SORT_KEYS[sort]
    # Tasks without a value (no dueDate) always go last, whatever the direction.
    present = [t for t in tasks if key(t) is not None]
    missing = [t for t in tasks if key(t) is None]
    return sorted(present, key=key, reverse=descending) + missing


def apply_list_query(tasks: list[Task], q: TaskListQuery) -> list[Task]:
    items = [t for t in tasks if _matches(t, q)]
    if q.sort or q.order:
        items = _sort(items, q.sort or "createdAt", q.order == "desc")
    if q.limit:
        items = items[: q.limit]
    return items

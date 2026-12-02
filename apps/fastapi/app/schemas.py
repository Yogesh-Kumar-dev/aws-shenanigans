"""Pydantic models: what the API accepts and returns.

Python code uses snake_case; the JSON on the wire uses camelCase (dueDate,
createdAt, ...) so responses match the Node crud-api exactly. The
`alias_generator` does that translation in both directions.
"""

from datetime import UTC, datetime
from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)
from pydantic.alias_generators import to_camel

MAX_COMMENT_LENGTH = 2000

NonEmptyStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


def _assume_utc(value: datetime) -> datetime:
    # "2026-08-01T00:00:00" (no offset) is treated as UTC, so every datetime we
    # store and compare is timezone-aware. Mixing naive and aware raises TypeError.
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


UtcDatetime = Annotated[datetime, AfterValidator(_assume_utc)]


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class InputModel(CamelModel):
    # Reject unknown fields with 422 instead of silently ignoring them. This also
    # stops clients from setting server-owned fields like `id` or `createdAt`.
    model_config = ConfigDict(extra="forbid")


def _require_some_fields(model: BaseModel, nullable: set[str] = frozenset()) -> None:
    """Shared rule for partial updates (PATCH)."""
    if not model.model_fields_set:
        raise ValueError("Provide at least one field to update")
    for name in model.model_fields_set - nullable:
        if getattr(model, name) is None:
            raise ValueError(f"`{to_camel(name)}` cannot be null")


# --------------------------------------------------------------------------- tasks


class Priority(StrEnum):
    low = "low"
    medium = "medium"
    high = "high"


class TaskCreate(InputModel):
    title: Annotated[NonEmptyStr, Field(max_length=200, examples=["Write the AWS demo"])]
    description: str = ""
    done: bool = False
    priority: Priority = Priority.medium
    due_date: UtcDatetime | None = None
    tags: list[str] = Field(default_factory=list)


class TaskUpdate(InputModel):
    """Every field optional; only the fields you send are changed."""

    title: Annotated[NonEmptyStr, Field(max_length=200)] | None = None
    description: str | None = None
    done: bool | None = None
    priority: Priority | None = None
    due_date: UtcDatetime | None = None  # explicit null clears the due date
    tags: list[str] | None = None

    @model_validator(mode="after")
    def _check(self) -> Self:
        _require_some_fields(self, nullable={"due_date"})
        return self


class Task(CamelModel):
    id: str
    title: str
    description: str
    done: bool
    priority: Priority
    due_date: datetime | None
    tags: list[str]
    created_at: datetime
    updated_at: datetime


class TaskList(CamelModel):
    count: int
    items: list[Task]


class TaskListQuery(CamelModel):
    """Query string filters for GET /tasks. Same semantics as the Node API."""

    done: bool | None = None
    priority: Priority | None = None
    q: str | None = Field(None, description="Case-insensitive match on title + description.")
    tag: str | None = None
    due_before: UtcDatetime | None = None
    due_after: UtcDatetime | None = None
    sort: Literal["createdAt", "dueDate", "priority", "title"] | None = None
    order: Literal["asc", "desc"] | None = None
    limit: int | None = Field(None, ge=1)


# ------------------------------------------------------------------------ comments


class CommentCreate(InputModel):
    body: Annotated[NonEmptyStr, Field(max_length=MAX_COMMENT_LENGTH)]
    author: NonEmptyStr = "anonymous"


class CommentUpdate(InputModel):
    body: Annotated[NonEmptyStr, Field(max_length=MAX_COMMENT_LENGTH)]


class Comment(CamelModel):
    task_id: str
    comment_id: str
    body: str
    author: str
    created_at: datetime
    updated_at: datetime


class CommentList(CamelModel):
    count: int
    items: list[Comment]

"""DynamoDB backend, using this app's own tables (not the Node stack's).

    fastapi-<stage>-tasks     PK id
    fastapi-<stage>-comments  PK taskId, SK commentId

Items are stored with the same camelCase attribute names the API returns.
On EC2, credentials come from the instance role; boto3 finds them automatically.
"""

from typing import Any

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from app.config import Settings
from app.schemas import Comment, Task


def _to_item(model: Task | Comment) -> dict[str, Any]:
    return model.model_dump(mode="json", by_alias=True)


def _is_conditional_failure(err: ClientError) -> bool:
    return err.response["Error"]["Code"] == "ConditionalCheckFailedException"


class DynamoDBRepository:
    def __init__(self, tasks_table: Any, comments_table: Any) -> None:
        self._tasks = tasks_table
        self._comments = comments_table

    @classmethod
    def from_settings(cls, settings: Settings) -> "DynamoDBRepository":
        resource = boto3.resource(
            "dynamodb",
            region_name=settings.aws_region,
            endpoint_url=settings.dynamodb_endpoint_url,
        )
        return cls(resource.Table(settings.tasks_table), resource.Table(settings.comments_table))

    # ------------------------------------------------------------------ helpers

    @staticmethod
    def _put(table: Any, item: dict[str, Any], condition: str | None) -> bool:
        kwargs: dict[str, Any] = {"Item": item}
        if condition:
            kwargs["ConditionExpression"] = condition
        try:
            table.put_item(**kwargs)
            return True
        except ClientError as err:
            if _is_conditional_failure(err):
                return False
            raise

    @staticmethod
    def _delete(table: Any, key: dict[str, str], condition: str) -> bool:
        try:
            table.delete_item(Key=key, ConditionExpression=condition)
            return True
        except ClientError as err:
            if _is_conditional_failure(err):
                return False
            raise

    @staticmethod
    def _paginate(method: Any, **kwargs: Any) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        while True:
            page = method(**kwargs)
            items.extend(page.get("Items", []))
            if "LastEvaluatedKey" not in page:
                return items
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    # -------------------------------------------------------------------- tasks

    def put_task(self, task: Task, *, must_exist: bool = False) -> bool:
        # The condition stops an update from resurrecting a concurrently deleted task.
        return self._put(
            self._tasks, _to_item(task), "attribute_exists(id)" if must_exist else None
        )

    def get_task(self, task_id: str) -> Task | None:
        item = self._tasks.get_item(Key={"id": task_id}).get("Item")
        return Task.model_validate(item) if item else None

    def list_tasks(self) -> list[Task]:
        # Scan + filter in Python, same trade-off as the Node API. Fine for a demo.
        return [Task.model_validate(i) for i in self._paginate(self._tasks.scan)]

    def delete_task(self, task_id: str) -> bool:
        return self._delete(self._tasks, {"id": task_id}, "attribute_exists(id)")

    # ----------------------------------------------------------------- comments

    def put_comment(self, comment: Comment, *, must_exist: bool = False) -> bool:
        condition = "attribute_exists(commentId)" if must_exist else None
        return self._put(self._comments, _to_item(comment), condition)

    def get_comment(self, task_id: str, comment_id: str) -> Comment | None:
        item = self._comments.get_item(Key={"taskId": task_id, "commentId": comment_id}).get("Item")
        return Comment.model_validate(item) if item else None

    def list_comments(self, task_id: str) -> list[Comment]:
        # One partition per task, so this is a Query, not a Scan.
        items = self._paginate(
            self._comments.query, KeyConditionExpression=Key("taskId").eq(task_id)
        )
        return [Comment.model_validate(i) for i in items]

    def delete_comment(self, task_id: str, comment_id: str) -> bool:
        return self._delete(
            self._comments,
            {"taskId": task_id, "commentId": comment_id},
            "attribute_exists(commentId)",
        )

    def delete_comments_for_task(self, task_id: str) -> int:
        keys = self._paginate(
            self._comments.query,
            KeyConditionExpression=Key("taskId").eq(task_id),
            ProjectionExpression="taskId, commentId",
        )
        # batch_writer groups deletes into 25-item BatchWriteItem calls and
        # retries unprocessed items for us (the Node version does this by hand).
        with self._comments.batch_writer() as batch:
            for key in keys:
                batch.delete_item(Key=key)
        return len(keys)

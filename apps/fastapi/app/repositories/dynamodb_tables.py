"""Create the two tables. Used for DynamoDB Local and tests only.

On AWS the tables come from infra/dynamodb.yml (CloudFormation); keep the key
schemas here identical to that template.
"""

from typing import Any


def create_tables(resource: Any, tasks_table: str, comments_table: str) -> None:
    existing = {t.name for t in resource.tables.all()}
    specs = {
        tasks_table: [("id", "HASH")],
        comments_table: [("taskId", "HASH"), ("commentId", "RANGE")],
    }
    for name, keys in specs.items():
        if name in existing:
            continue
        resource.create_table(
            TableName=name,
            BillingMode="PAY_PER_REQUEST",
            KeySchema=[{"AttributeName": a, "KeyType": k} for a, k in keys],
            AttributeDefinitions=[{"AttributeName": a, "AttributeType": "S"} for a, _ in keys],
        ).wait_until_exists()

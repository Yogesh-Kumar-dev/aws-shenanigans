"""Create the tables in DynamoDB Local (docker compose runs this for you).

    STORAGE=dynamodb DYNAMODB_ENDPOINT_URL=http://localhost:8001 \
        python -m scripts.create_local_tables

Refuses to run without DYNAMODB_ENDPOINT_URL so it can never touch real AWS;
the AWS tables are created by infra/dynamodb.yml.
"""

import sys

import boto3

from app.config import get_settings
from app.repositories.dynamodb_tables import create_tables


def main() -> int:
    settings = get_settings()
    if not settings.dynamodb_endpoint_url:
        print("DYNAMODB_ENDPOINT_URL is not set; refusing to create tables on AWS.")
        return 1
    resource = boto3.resource(
        "dynamodb",
        region_name=settings.aws_region,
        endpoint_url=settings.dynamodb_endpoint_url,
    )
    create_tables(resource, settings.tasks_table, settings.comments_table)
    print(f"Tables ready: {settings.tasks_table}, {settings.comments_table}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

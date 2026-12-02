from collections.abc import Iterator

import boto3
import pytest
from fastapi.testclient import TestClient
from moto import mock_aws

from app.main import create_app
from app.repositories import InMemoryRepository, Repository
from app.repositories.dynamodb import DynamoDBRepository
from app.repositories.dynamodb_tables import create_tables


@pytest.fixture
def dynamodb_repo(monkeypatch: pytest.MonkeyPatch) -> Iterator[DynamoDBRepository]:
    """A DynamoDBRepository backed by moto's in-process fake DynamoDB."""
    for var in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"):
        monkeypatch.setenv(var, "testing")
    with mock_aws():
        resource = boto3.resource("dynamodb", region_name="ap-south-2")
        create_tables(resource, "tasks", "comments")
        yield DynamoDBRepository(resource.Table("tasks"), resource.Table("comments"))


# Run every API test against BOTH backends: they must behave identically.
@pytest.fixture(params=["memory", "dynamodb"])
def repo(request: pytest.FixtureRequest) -> Repository:
    if request.param == "memory":
        return InMemoryRepository()
    return request.getfixturevalue("dynamodb_repo")


@pytest.fixture
def client(repo: Repository) -> Iterator[TestClient]:
    with TestClient(create_app(repo)) as c:
        yield c


@pytest.fixture
def task(client: TestClient) -> dict:
    return client.post("/api/tasks", json={"title": "Parent task"}).json()

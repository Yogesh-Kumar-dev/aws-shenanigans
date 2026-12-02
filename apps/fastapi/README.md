# fastapi (Python, EC2)

The same **Tasks → Comments** API as [`apps/node`](../node), rebuilt with
FastAPI and meant to run on an EC2 instance instead of Lambda:

```text
Client  ->  (Nginx / ALB)  ->  Uvicorn + FastAPI on EC2  ->  DynamoDB
```

It uses **its own DynamoDB tables** (`fastapi-<stage>-tasks`,
`fastapi-<stage>-comments`), not the Node stack's. The two apps can be deployed,
removed, and changed independently without touching each other's data.

## Endpoints

Swagger UI: **`/api/docs`** · spec: `/api/openapi.json` · liveness: `/health`

| Method | Path                                         | Description                          |
| ------ | -------------------------------------------- | ------------------------------------ |
| POST   | `/api/tasks`                                 | Create a task.                       |
| GET    | `/api/tasks`                                 | List tasks (same filters as Node).   |
| GET    | `/api/tasks/{taskId}`                        | Get a task.                          |
| PATCH  | `/api/tasks/{taskId}`                        | Update only the fields you send.     |
| DELETE | `/api/tasks/{taskId}`                        | Delete a task **and its comments**.  |
| POST   | `/api/tasks/{taskId}/comments`               | Add a comment.                       |
| GET    | `/api/tasks/{taskId}/comments`               | List comments, oldest first.         |
| GET    | `/api/tasks/{taskId}/comments/{commentId}`   | Get a comment.                       |
| PATCH  | `/api/tasks/{taskId}/comments/{commentId}`   | Edit a comment's `body`.             |
| DELETE | `/api/tasks/{taskId}/comments/{commentId}`   | Delete a comment.                    |

List filters: `done`, `priority`, `q`, `tag`, `dueBefore`, `dueAfter`, `sort`
(`createdAt` \| `dueDate` \| `priority` \| `title`), `order` (`asc` \| `desc`),
`limit`.

### Differences from the Node API (on purpose)

| | Node (`apps/node`) | FastAPI (this app) |
| --- | --- | --- |
| Update verb | `PUT` with partial body | `PATCH` (partial is what PATCH means) |
| Validation error | `400 {"message": ...}` | `422 {"detail": [...]}` with the failing field |
| Unknown fields | ignored | rejected with 422 (blocks setting `id`, `createdAt`, ...) |
| Parent check | `assertTaskExists()` called in each function | `task: TaskDep` dependency on each route |
| Comment cascade | hand-written `BatchWriteItem` + retry loop | boto3 `batch_writer()` |
| JSON casing | camelCase | camelCase (Pydantic `alias_generator`) |

## Layout

```text
apps/fastapi/
|-- app/
|   |-- main.py               # create_app(): routers, /health, docs URLs
|   |-- config.py             # Settings from env vars (pydantic-settings)
|   |-- schemas.py            # Pydantic request/response models
|   |-- deps.py               # get_repository, get_task_or_404 (parent check)
|   |-- filters.py            # list filters/sort, mirrors node tasks-list.ts
|   |-- routers/
|   |   |-- tasks.py          # /api/tasks
|   |   `-- comments.py       # /api/tasks/{taskId}/comments
|   `-- repositories/
|       |-- base.py           # Repository protocol (the storage contract)
|       |-- memory.py         # dicts, for tests and quick runs
|       |-- dynamodb.py       # boto3, the real store
|       `-- dynamodb_tables.py# table definitions for DynamoDB Local / tests
|-- scripts/create_local_tables.py
|-- tests/                    # every API test runs against BOTH backends
|-- infra/dynamodb.yml        # CloudFormation: tables + EC2 role/profile
|-- Dockerfile
|-- docker-compose.yml        # api + DynamoDB Local
|-- pyproject.toml            # ruff, black, pytest
`-- requirements*.txt
```

Routers only talk to the `Repository` protocol, so swapping storage is a
config change (`STORAGE=memory|dynamodb`), not a code change.

## Run locally

**Option 1: in-memory, fastest.**

```bash
cd apps/fastapi
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
# http://localhost:8000/api/docs
```

**Option 2: DynamoDB Local in Docker, closest to production.**

```bash
docker compose up --build
# http://localhost:8000/api/docs
```

## Test

```bash
pytest          # 58 tests; API tests run on memory AND moto-backed DynamoDB
ruff check .
black --check .
```

## Configuration

| Env var                 | Default                | Notes                                  |
| ----------------------- | ---------------------- | -------------------------------------- |
| `STORAGE`               | `memory`               | `memory` or `dynamodb`.                |
| `AWS_REGION`            | `ap-south-2`           |                                        |
| `TASKS_TABLE`           | `fastapi-dev-tasks`    |                                        |
| `COMMENTS_TABLE`        | `fastapi-dev-comments` |                                        |
| `DYNAMODB_ENDPOINT_URL` | unset                  | Only for DynamoDB Local.               |
| `LOG_LEVEL`             | `INFO`                 |                                        |

## Deploy to EC2 (manual, for now)

1. **Create the tables and IAM role** (once per stage):

   ```bash
   aws cloudformation deploy \
     --stack-name fastapi-dev \
     --template-file infra/dynamodb.yml \
     --parameter-overrides Stage=dev \
     --capabilities CAPABILITY_NAMED_IAM \
     --region ap-south-2
   ```

   The tables have `DeletionPolicy: Retain`, so deleting the stack keeps the data.

2. **Give the instance access.** For a new instance, attach the
   `fastapi-dev-ec2` instance profile. For an existing instance that already has
   a role, attach the `fastapi-dev-dynamodb-access` managed policy to that role.
   No access keys on the box: boto3 picks up the role automatically.

3. **Run the container on the instance:**

   ```bash
   docker build -t fastapi-tasks .
   docker run -d --name fastapi --restart unless-stopped -p 8000:8000 \
     -e STORAGE=dynamodb -e AWS_REGION=ap-south-2 fastapi-tasks
   curl localhost:8000/health
   ```

4. Put Nginx (or an ALB) in front for HTTPS and open only 80/443 in the security
   group, not 8000.

Next steps: a CI job that builds the image, pushes it to ECR, and deploys it to
the instance through SSM, so there's no SSH.

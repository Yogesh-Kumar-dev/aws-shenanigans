# crud-api (Node.js runtime)

A small **tasks** CRUD API for learning the full serverless request path:

```text
Swagger UI  ->  API Gateway (HTTP API)  ->  Lambda  ->  DynamoDB
```

Deploy it, open `/docs`, and drive every endpoint from the browser with Swagger's
"Try it out". This is the Node.js service of the
[aws-shenanigans](../../README.md) repo.

## Endpoints

The CRUD operations are exposed under **two prefixes** that behave identically
but demonstrate two Lambda architectures (see [Two versions](#two-versions)):

| Method | v1 path (one Lambda/route) | v2 path (single Lambda) | Description                    |
| ------ | -------------------------- | ----------------------- | ------------------------------ |
| POST   | `/tasks`                   | `/v2/tasks`             | Create a task.                 |
| GET    | `/tasks`                   | `/v2/tasks`             | List tasks (filters below).    |
| GET    | `/tasks/{id}`              | `/v2/tasks/{id}`        | Get a task by id.              |
| PUT    | `/tasks/{id}`              | `/v2/tasks/{id}`        | Update writable fields.        |
| DELETE | `/tasks/{id}`              | `/v2/tasks/{id}`        | Delete a task (and its comments). |

### Comments (child of a task)

| Method | v1 path                                  | v2 path                                     | Description                  |
| ------ | ---------------------------------------- | ------------------------------------------- | ---------------------------- |
| POST   | `/tasks/{id}/comments`                   | `/v2/tasks/{id}/comments`                   | Add a comment to a task.     |
| GET    | `/tasks/{id}/comments`                   | `/v2/tasks/{id}/comments`                   | List a task's comments (oldest first). |
| GET    | `/tasks/{id}/comments/{commentId}`       | `/v2/tasks/{id}/comments/{commentId}`       | Get one comment.             |
| PUT    | `/tasks/{id}/comments/{commentId}`       | `/v2/tasks/{id}/comments/{commentId}`       | Edit a comment's `body`.     |
| DELETE | `/tasks/{id}/comments/{commentId}`       | `/v2/tasks/{id}/comments/{commentId}`       | Delete a comment.            |

Nested-resource rules:

- **Parent check first.** Every comment route loads the task; a missing task
  returns `404 No task found for id …`, even for list.
- **Scoped lookups.** A comment is addressed by `(taskId, commentId)`, so a real
  comment id under the wrong task is a 404, not a leak.
- **Cascade delete.** `DELETE /tasks/{id}` deletes the task, then batch-deletes
  its comments. If that cleanup fails it is logged, and the orphans are
  unreachable because of the parent check.
- The task segment is `{id}` (not `{taskId}`) so it matches the sibling
  `/tasks/{id}` routes.

Plus the docs routes:

| Method | Path             | Description                          |
| ------ | ---------------- | ------------------------------------ |
| GET    | `/openapi.json`  | The OpenAPI 3.0 spec (both versions).|
| GET    | `/docs`          | Swagger UI (interactive docs).       |

## Authentication

Every API route (v1 and v2, tasks and comments) is protected by a **Lambda
authorizer** that checks an `x-api-key` header. `/docs` and `/openapi.json` stay
public so Swagger UI can load.

```text
client --x-api-key--> API Gateway --> authorizer Lambda --allow--> route Lambda
```

| Request                     | Result                                             |
| --------------------------- | -------------------------------------------------- |
| No `x-api-key` header       | `401`, answered by API Gateway (authorizer not called). |
| Wrong key                   | `403`.                                             |
| Right key                   | Route runs as normal.                              |

- **The key** is a SecureString in SSM at `/crud-api/<stage>/api-key`. Create
  it once per stage, before or after deploying (until it exists, every request
  is denied):

  ```bash
  aws ssm put-parameter --region ap-south-2 --type SecureString \
    --name /crud-api/dev/api-key --value "$(openssl rand -hex 32)"
  ```

- **Rotation:** the parameter can hold several comma-separated keys. Set it to
  `old,new`, move clients to `new`, then set it to `new`. Old keys keep working
  for up to ~5 minutes afterwards (API Gateway caches decisions for
  `resultTtlInSeconds: 300`, and the authorizer caches the SSM value).
- **Fails closed:** if SSM can't be read, requests are denied.
- **Swagger UI:** click **Authorize**, paste the key, then use "Try it out".
- **How it's applied:** the
  [`serverless-global-authorizer`](https://www.npmjs.com/package/serverless-global-authorizer)
  plugin adds the authorizer to every `httpApi` event; the docs routes opt out
  with `globalAuthorizerEnabled: false`. The plugin is pinned to `1.0.2` and
  hasn't been updated since 2023, so CI runs `pnpm check:auth` after
  `serverless package` and fails if any route in the generated CloudFormation is
  missing the authorizer.
- **Local:** `serverless offline` runs the authorizer too (it needs AWS access
  to SSM); add `--noAuth` to skip it.

```bash
curl -H "x-api-key: $API_KEY" "$API_URL/tasks"
```

## Two versions

Both versions call the same core operations in [`lib/tasks.js`](lib/tasks.js), so
their behavior is identical. Only the deployment shape differs:

- **v1 — one Lambda per route** ([`functions/tasks/`](functions/tasks)). Five
  single-purpose functions (`create-task`, `list-tasks`, ...). Fine-grained IAM,
  metrics, and logs per route; a bad deploy only affects one route.
- **v2 — one Lambda for everything** ([`functions/tasks-v2/handler.ts`](functions/tasks-v2/handler.ts)).
  A single function wired to all `/v2/tasks*` routes, tasks and comments. With a
  nested resource, the HTTP method alone is ambiguous (four different `GET`s),
  so it routes on API Gateway's `routeKey` (method + path template). Fewer moving
  parts and one warm container for every route, but coarser IAM/metrics/logs and
  a larger blast radius.

### List filters

`GET /tasks` accepts these optional query parameters (all documented in Swagger):

| Param                   | Effect                                                  |
| ----------------------- | ------------------------------------------------------- |
| `done`                  | `true` / `false` — completion state.                    |
| `priority`              | `low` / `medium` / `high` — exact priority.             |
| `q`                     | Case-insensitive substring on title + description.      |
| `tag`                   | Only tasks that include this tag.                       |
| `dueBefore` / `dueAfter`| ISO-8601 range on `dueDate`.                            |
| `sort` / `order`        | Sort by `createdAt` \| `dueDate` \| `priority` \| `title`, `asc`/`desc`. |
| `limit`                 | Max number of tasks returned.                           |

Example:

```bash
curl -H "x-api-key: $API_KEY" "$API_URL/tasks?done=false&priority=high&q=demo&sort=dueDate&order=asc&limit=10"
```

## Data model

Single DynamoDB table `crud-api-<stage>-tasks`, on-demand billing, string
partition key `id`:

| Attribute     | Type     | Notes                                    |
| ------------- | -------- | ---------------------------------------- |
| `id`          | string   | UUID, partition key.                     |
| `title`       | string   | Required on create.                      |
| `description` | string   | Optional.                                |
| `done`        | boolean  | Default `false`.                         |
| `priority`    | string   | `low` \| `medium` \| `high` (def. medium).|
| `dueDate`     | string   | Optional ISO-8601 timestamp.             |
| `tags`        | string[] | Optional.                                |
| `createdAt`   | string   | ISO-8601, set on create.                 |
| `updatedAt`   | string   | ISO-8601, set on create + update.        |

Comments live in a second table, `crud-api-<stage>-comments`:

| Attribute   | Type   | Notes                                             |
| ----------- | ------ | ------------------------------------------------- |
| `taskId`    | string | **Partition key** — the parent task's `id`.       |
| `commentId` | string | **Sort key** — UUID, unique within the task.      |
| `body`      | string | Required, 1–2000 chars.                           |
| `author`    | string | Optional, defaults to `anonymous`.                |
| `createdAt` | string | ISO-8601, set on create.                          |
| `updatedAt` | string | ISO-8601, set on create + update.                 |

Because every comment of a task shares one partition, listing them is a single
`Query` — the access pattern DynamoDB is built for — instead of a `Scan`.

> The task list endpoint uses `Scan` + in-memory filtering for clarity. That is fine
> for a demo; at scale you would model access patterns with a sort key / GSIs and
> use `Query` + `FilterExpression` instead.

## Layout

```text
apps/node/
|-- serverless.yml            # service: crud-api, 14 functions + 2 DynamoDB tables
|-- package.json
|-- .env.example
|-- events/                   # sample payloads for `serverless invoke local`
|-- lib/
|   |-- db.js                 # shared DynamoDB Document client
|   |-- http.js               # json()/parseBody()/handler() + HttpError
|   |-- tasks-crud.ts         # core task CRUD ops, shared by v1 and v2
|   |-- tasks-list.ts         # task list filters/sort
|   |-- comments.ts           # comment CRUD (child of a task)
|   |-- comments-cleanup.ts   # cascade delete of a task's comments
|   |-- authorizer.ts         # API key check (SSM, constant-time compare)
|   `-- openapi.js            # the OpenAPI spec (paths, filters, schemas)
|-- scripts/
|   |-- generate-openapi.ts
|   `-- check-route-auth.ts   # CI: every route except docs has the authorizer
`-- functions/
    |-- auth/                 # Lambda authorizer
    |-- tasks/                # v1: create/list/get/update/delete (one Lambda each)
    |-- comments/             # v1: create/list/get/update/delete comments
    |-- tasks-v2/             # v2: single Lambda routing on method + path
    `-- docs/                 # openapi.js (spec) + swagger.js (UI page)
```

Handlers are ES modules (`"type": "module"`) and are bundled by the Serverless
Framework v4 built-in esbuild, so `node_modules` is not shipped raw.

## Environment variables

| Name          | Description                                          |
| ------------- | ---------------------------------------------------- |
| `STAGE`       | Deployment stage. Defaults to `dev`.                 |
| `AWS_REGION`  | AWS region. Defaults to `ap-south-2`.                |
| `LOG_LEVEL`   | Logging level. Defaults to `INFO`.                   |
| `TASKS_TABLE` | DynamoDB table name. Set automatically from service/stage. |
| `COMMENTS_TABLE` | Comments table name. Set automatically from service/stage. |
| `API_KEY_PARAM` | SSM parameter holding the API key(s). Set automatically. |

Copy `.env.example` to `.env` for local development. `.env` is gitignored.

## Develop & deploy

Install dependencies from the repo root (pnpm workspace):

```bash
pnpm install
```

Run a function locally against a sample event (edit the `id` in the get/update/
delete events first):

```bash
cd apps/node
pnpm run invoke:create
pnpm run invoke:list
```

Deploy (from the repo root):

```bash
pnpm run deploy:node
```

Or from this directory, targeting a stage/region:

```bash
pnpm exec serverless deploy --stage dev
```

The deploy output prints the HTTP API base URL. Open **`<base-url>/docs`** in a
browser to use Swagger UI against the live stack.

## IAM

Tasks table:

```yaml
- dynamodb:PutItem
- dynamodb:GetItem
- dynamodb:UpdateItem
- dynamodb:DeleteItem
- dynamodb:Scan
```

Comments table (`Query` instead of `Scan`, plus `BatchWriteItem` for the cascade):

```yaml
- dynamodb:PutItem
- dynamodb:GetItem
- dynamodb:UpdateItem
- dynamodb:DeleteItem
- dynamodb:Query
- dynamodb:BatchWriteItem
```

Authorizer: `ssm:GetParameter` on `/crud-api/<stage>/api-key`, and
`kms:Decrypt` only via SSM. Plus the standard CloudWatch Logs permissions.

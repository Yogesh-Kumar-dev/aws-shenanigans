import { z } from "zod";
import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

// Every documented route needs the x-api-key header (checked by the Lambda
// authorizer). Applied document-wide below; /docs and /openapi.json are not in
// the spec, so they stay public. Swagger UI shows an "Authorize" button for it.
const apiKeyAuth = registry.registerComponent("securitySchemes", "ApiKeyAuth", {
  type: "apiKey",
  in: "header",
  name: "x-api-key",
  description: "API key, stored in SSM at /crud-api/<stage>/api-key.",
});

export const PrioritySchema = z.enum(["low", "medium", "high"]).openapi("Priority");

export const TaskSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    description: z.string(),
    done: z.boolean(),
    priority: PrioritySchema,
    dueDate: z.iso.datetime().nullable(),
    tags: z.array(z.string()),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("Task");

export const TaskInputSchema = z
  .object({
    title: z.string().openapi({ example: "Write the AWS demo" }),
    description: z.string().optional().openapi({ example: "Wire Swagger to DynamoDB" }),
    done: z.boolean().optional().openapi({ default: false }),
    priority: PrioritySchema.optional().openapi({ default: "medium" }),
    dueDate: z.iso.datetime().nullable().optional().openapi({ example: "2026-08-01T00:00:00Z" }),
    tags: z.array(z.string()).optional().openapi({ example: ["aws", "demo"] }),
  })
  .openapi("TaskInput");

export const TaskUpdateSchema = z
  .object({
    title: z.string().optional(),
    description: z.string().optional(),
    done: z.boolean().optional(),
    priority: PrioritySchema.optional(),
    dueDate: z.iso.datetime().nullable().optional(),
    tags: z.array(z.string()).optional(),
  })
  .openapi("TaskUpdate");

export const ListResultSchema = z
  .object({
    count: z.number(),
    items: z.array(TaskSchema),
  })
  .openapi("ListResult");

const idParam = z.object({
  id: z.string().openapi({ param: { name: "id", in: "path" }, description: "Task id." }),
});

export const ListQuerySchema = z.object({
  done: z.string().optional().openapi({ param: { name: "done", in: "query" }, description: "Filter by completion state." }),
  priority: z.enum(["low", "medium", "high"]).optional().openapi({ param: { name: "priority", in: "query" }, description: "Filter by exact priority." }),
  q: z.string().optional().openapi({ param: { name: "q", in: "query" }, description: "Case-insensitive substring match on title and description." }),
  tag: z.string().optional().openapi({ param: { name: "tag", in: "query" }, description: "Only tasks that include this tag." }),
  dueBefore: z.iso.datetime().optional().openapi({ param: { name: "dueBefore", in: "query" }, description: "Only tasks with dueDate before this ISO timestamp." }),
  dueAfter: z.iso.datetime().optional().openapi({ param: { name: "dueAfter", in: "query" }, description: "Only tasks with dueDate at/after this ISO timestamp." }),
  sort: z.enum(["createdAt", "dueDate", "priority", "title"]).optional().openapi({ param: { name: "sort", in: "query" }, description: "Field to sort by." }),
  order: z.enum(["asc", "desc"]).optional().openapi({ param: { name: "order", in: "query" }, description: "Sort direction." }),
  limit: z.string().optional().openapi({ param: { name: "limit", in: "query" }, description: "Maximum number of tasks to return." }),
});

const listFilters = { query: ListQuerySchema };

registry.registerPath({
  method: "get",
  path: "/api/tasks",
  tags: ["Tasks (v1)"],
  operationId: "listTasksV1",
  summary: "List tasks",
  request: listFilters,
  responses: {
    200: {
      description: "Matching tasks.",
      content: { "application/json": { schema: ListResultSchema } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/tasks",
  tags: ["Tasks (v1)"],
  operationId: "createTaskV1",
  summary: "Create a task",
  request: {
    body: { required: true, content: { "application/json": { schema: TaskInputSchema } } },
  },
  responses: {
    201: {
      description: "Created task.",
      content: { "application/json": { schema: TaskSchema } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/tasks/{id}",
  tags: ["Tasks (v1)"],
  operationId: "getTaskV1",
  summary: "Get a task by id",
  request: { params: idParam },
  responses: {
    200: {
      description: "The task.",
      content: { "application/json": { schema: TaskSchema } },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/api/tasks/{id}",
  tags: ["Tasks (v1)"],
  operationId: "updateTaskV1",
  summary: "Update a task",
  request: {
    params: idParam,
    body: { required: true, content: { "application/json": { schema: TaskUpdateSchema } } },
  },
  responses: {
    200: {
      description: "The updated task.",
      content: { "application/json": { schema: TaskSchema } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/api/tasks/{id}",
  tags: ["Tasks (v1)"],
  operationId: "deleteTaskV1",
  summary: "Delete a task",
  request: { params: idParam },
  responses: {
    204: { description: "Deleted." },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v2/tasks",
  tags: ["Tasks (v2)"],
  operationId: "listTasksV2",
  summary: "List tasks",
  request: listFilters,
  responses: {
    200: {
      description: "Matching tasks.",
      content: { "application/json": { schema: ListResultSchema } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v2/tasks",
  tags: ["Tasks (v2)"],
  operationId: "createTaskV2",
  summary: "Create a task",
  request: {
    body: { required: true, content: { "application/json": { schema: TaskInputSchema } } },
  },
  responses: {
    201: {
      description: "Created task.",
      content: { "application/json": { schema: TaskSchema } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v2/tasks/{id}",
  tags: ["Tasks (v2)"],
  operationId: "getTaskV2",
  summary: "Get a task by id",
  request: { params: idParam },
  responses: {
    200: {
      description: "The task.",
      content: { "application/json": { schema: TaskSchema } },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/api/v2/tasks/{id}",
  tags: ["Tasks (v2)"],
  operationId: "updateTaskV2",
  summary: "Update a task",
  request: {
    params: idParam,
    body: { required: true, content: { "application/json": { schema: TaskUpdateSchema } } },
  },
  responses: {
    200: {
      description: "The updated task.",
      content: { "application/json": { schema: TaskSchema } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/api/v2/tasks/{id}",
  tags: ["Tasks (v2)"],
  operationId: "deleteTaskV2",
  summary: "Delete a task",
  request: { params: idParam },
  responses: {
    204: { description: "Deleted." },
  },
});

// ---------------------------------------------------------------------------
// Comments — child resource nested under a task: /tasks/{id}/comments
// ---------------------------------------------------------------------------

export const CommentSchema = z
  .object({
    taskId: z.uuid(),
    commentId: z.uuid(),
    body: z.string(),
    author: z.string(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("Comment");

const CommentInputSchema = z
  .object({
    body: z.string().max(2000).openapi({ example: "Blocked on the IAM role, will retry tomorrow." }),
    author: z.string().optional().openapi({ example: "yogesh", default: "anonymous" }),
  })
  .openapi("CommentInput");

const CommentUpdateSchema = z
  .object({
    body: z.string().max(2000).openapi({ example: "IAM role fixed, deploy is green." }),
  })
  .openapi("CommentUpdate");

export const CommentListResultSchema = z
  .object({
    count: z.number(),
    items: z.array(CommentSchema),
  })
  .openapi("CommentListResult");

const taskIdParam = z.object({
  id: z.string().openapi({ param: { name: "id", in: "path" }, description: "Parent task id." }),
});

const commentParams = taskIdParam.extend({
  commentId: z.string().openapi({ param: { name: "commentId", in: "path" }, description: "Comment id." }),
});

const notFound = { 404: { description: "Task (or comment) not found." } };

// Comment routes are identical for v1 and v2 apart from the prefix and tag,
// so register both from one definition.
for (const [version, prefix] of [
  ["V1", "/api"],
  ["V2", "/api/v2"],
] as const) {
  const tags = [`Comments (${version.toLowerCase()})`];
  const collection = `${prefix}/tasks/{id}/comments`;
  const item = `${collection}/{commentId}`;

  registry.registerPath({
    method: "get",
    path: collection,
    tags,
    operationId: `listComments${version}`,
    summary: "List comments on a task (oldest first)",
    request: { params: taskIdParam },
    responses: {
      200: {
        description: "The task's comments.",
        content: { "application/json": { schema: CommentListResultSchema } },
      },
      ...notFound,
    },
  });

  registry.registerPath({
    method: "post",
    path: collection,
    tags,
    operationId: `createComment${version}`,
    summary: "Add a comment to a task",
    request: {
      params: taskIdParam,
      body: { required: true, content: { "application/json": { schema: CommentInputSchema } } },
    },
    responses: {
      201: {
        description: "Created comment.",
        content: { "application/json": { schema: CommentSchema } },
      },
      ...notFound,
    },
  });

  registry.registerPath({
    method: "get",
    path: item,
    tags,
    operationId: `getComment${version}`,
    summary: "Get a comment",
    request: { params: commentParams },
    responses: {
      200: {
        description: "The comment.",
        content: { "application/json": { schema: CommentSchema } },
      },
      ...notFound,
    },
  });

  registry.registerPath({
    method: "put",
    path: item,
    tags,
    operationId: `updateComment${version}`,
    summary: "Edit a comment's body",
    request: {
      params: commentParams,
      body: { required: true, content: { "application/json": { schema: CommentUpdateSchema } } },
    },
    responses: {
      200: {
        description: "The updated comment.",
        content: { "application/json": { schema: CommentSchema } },
      },
      ...notFound,
    },
  });

  registry.registerPath({
    method: "delete",
    path: item,
    tags,
    operationId: `deleteComment${version}`,
    summary: "Delete a comment",
    request: { params: commentParams },
    responses: {
      204: { description: "Deleted." },
      ...notFound,
    },
  });
}

const generator = new OpenApiGeneratorV3(registry.definitions);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function generateSpec(): Record<string, any> {
  return generator.generateDocument({
    openapi: "3.0.3",
    info: {
      title: "Tasks CRUD API",
      version: "1.0.0",
      description:
        "A learning demo: Swagger UI -> API Gateway (HTTP API) -> Lambda -> DynamoDB. " +
        "v1 routes use one Lambda per route; v2 routes use a single Lambda that switches on method.",
    },
    servers: [{ url: "/", description: "This deployment" }],
    security: [{ [apiKeyAuth.name]: [] }],
  });
}

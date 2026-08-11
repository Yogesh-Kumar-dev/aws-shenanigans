// v2 — all task CRUD in ONE Lambda, routed by HTTP method.
//
// This is the "fat function" / monolithic-router pattern, in contrast to v1
// where each route is its own Lambda (functions/tasks/*). Both call the exact
// same core operations in lib/tasks.js, so behavior is identical; only the
// packaging/deployment shape differs.
//
// Trade-offs vs v1:
//  + One function to deploy; one warm container serves every route.
//  + Shared code/imports load once per container.
//  - Coarser IAM/metrics/logs (all methods share one role, one log group).
//  - Larger blast radius: a bad deploy takes down every route at once.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { HttpError, handler, json, parseBody } from "../../lib/http.js";
import {
  createTask,
  deleteTask,
  getTask,
  updateTask,
} from "../../lib/tasks-crud.js";
import { listTasks } from "../../lib/tasks-list.js";

type RouteHandler = (
  event: APIGatewayProxyEventV2,
  id: string | undefined,
) => Promise<APIGatewayProxyResult>;

const handlePost: RouteHandler = async (event) => {
  return json(201, await createTask(parseBody(event)));
};

const handleGet: RouteHandler = async (event, id) => {
  return id
    ? json(200, await getTask(id))
    : json(200, await listTasks(event.queryStringParameters ?? {}));
};

const handlePut: RouteHandler = async (event, id) => {
  return json(200, await updateTask(id, parseBody(event)));
};

const handleDelete: RouteHandler = async (_event, id) => {
  await deleteTask(id);
  return { statusCode: 204, body: "" };
};

const routes: Record<string, RouteHandler> = {
  POST: handlePost,
  GET: handleGet,
  PUT: handlePut,
  DELETE: handleDelete,
};

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const method = event.requestContext?.http?.method;
    const id = event.pathParameters?.id;

    const route = method ? routes[method] : undefined;
    if (!route) {
      throw new HttpError(405, `Method ${method ?? "unknown"} not allowed`);
    }

    return route(event, id);
  },
);

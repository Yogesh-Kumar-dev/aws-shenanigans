// v2 — all task AND comment CRUD in ONE Lambda, routed by method + path.
//
// This is the "fat function" / monolithic-router pattern, in contrast to v1
// where each route is its own Lambda (functions/tasks/*, functions/comments/*).
// Both call the exact same core operations in lib/, so behavior is identical;
// only the packaging/deployment shape differs.
//
// With only one resource, switching on the HTTP method was enough. Adding a
// nested resource means GET can be "list tasks", "get task", "list comments"
// or "get comment", so the router now matches on the full route instead:
// API Gateway's `routeKey` (e.g. "GET /api/v2/tasks/{id}/comments"), with the
// stage prefix stripped.
//
// Trade-offs vs v1:
//  + One function to deploy; one warm container serves every route.
//  + Shared code/imports load once per container.
//  - Coarser IAM/metrics/logs (all routes share one role, one log group).
//  - Larger blast radius: a bad deploy takes down every route at once.
//  - You now own a (tiny) router — exactly what frameworks like FastAPI do.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import {
  createComment,
  deleteComment,
  getComment,
  listComments,
  updateComment,
} from "../../lib/comments.js";
import { HttpError, handler, json, parseBody } from "../../lib/http.js";
import {
  createTask,
  deleteTask,
  getTask,
  updateTask,
} from "../../lib/tasks-crud.js";
import { listTasks } from "../../lib/tasks-list.js";

type Params = { id?: string; commentId?: string };
type RouteHandler = (
  event: APIGatewayProxyEventV2,
  params: Params,
) => Promise<APIGatewayProxyResult>;

const noContent = (): APIGatewayProxyResult => ({ statusCode: 204, body: "" });

const routes: Record<string, RouteHandler> = {
  // Tasks
  "POST /tasks": async (e) => json(201, await createTask(parseBody(e))),
  "GET /tasks": async (e) => json(200, await listTasks(e.queryStringParameters ?? {})),
  "GET /tasks/{id}": async (_e, p) => json(200, await getTask(p.id)),
  "PUT /tasks/{id}": async (e, p) => json(200, await updateTask(p.id, parseBody(e))),
  "DELETE /tasks/{id}": async (_e, p) => {
    await deleteTask(p.id);
    return noContent();
  },

  // Comments (child of a task)
  "POST /tasks/{id}/comments": async (e, p) => json(201, await createComment(p.id, parseBody(e))),
  "GET /tasks/{id}/comments": async (_e, p) => json(200, await listComments(p.id)),
  "GET /tasks/{id}/comments/{commentId}": async (_e, p) =>
    json(200, await getComment(p.id, p.commentId)),
  "PUT /tasks/{id}/comments/{commentId}": async (e, p) =>
    json(200, await updateComment(p.id, p.commentId, parseBody(e))),
  "DELETE /tasks/{id}/comments/{commentId}": async (_e, p) => {
    await deleteComment(p.id, p.commentId);
    return noContent();
  },
};

// "GET /api/v2/tasks/{id}/comments" -> "GET /tasks/{id}/comments"
export function normalizeRouteKey(routeKey: string | undefined): string | undefined {
  return routeKey?.replace(/^(\S+) .*?\/v2(?=\/)/, "$1 ");
}

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const key = normalizeRouteKey(event.routeKey);
    const route = key ? routes[key] : undefined;
    if (!route) {
      throw new HttpError(404, `No route for ${event.routeKey ?? "unknown request"}`);
    }
    return route(event, event.pathParameters ?? {});
  },
);

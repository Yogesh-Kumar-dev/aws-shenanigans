import { describe, it, expect, vi, beforeEach } from "vitest";
import type { APIGatewayProxyEventV2 } from "aws-lambda";

vi.mock("../../lib/tasks-crud.js", () => ({
  createTask: vi.fn(async () => ({ id: "t1" })),
  getTask: vi.fn(async (id: string) => ({ id })),
  updateTask: vi.fn(async (id: string) => ({ id })),
  deleteTask: vi.fn(async () => undefined),
}));
vi.mock("../../lib/tasks-list.js", () => ({
  listTasks: vi.fn(async () => ({ count: 0, items: [] })),
}));
vi.mock("../../lib/comments.js", () => ({
  createComment: vi.fn(async (id: string) => ({ taskId: id, commentId: "c1" })),
  listComments: vi.fn(async () => ({ count: 0, items: [] })),
  getComment: vi.fn(async (id: string, commentId: string) => ({ taskId: id, commentId })),
  updateComment: vi.fn(async (id: string, commentId: string) => ({ taskId: id, commentId })),
  deleteComment: vi.fn(async () => undefined),
}));

import { handle, normalizeRouteKey } from "./handler.js";
import * as comments from "../../lib/comments.js";
import * as tasks from "../../lib/tasks-crud.js";

function event(routeKey: string, pathParameters?: Record<string, string>, body?: unknown) {
  return {
    routeKey,
    pathParameters,
    body: body === undefined ? undefined : JSON.stringify(body),
  } as unknown as APIGatewayProxyEventV2;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("normalizeRouteKey", () => {
  it.each([
    ["GET /api/v2/tasks", "GET /tasks"],
    ["PUT /api/v2/tasks/{id}", "PUT /tasks/{id}"],
    ["GET /api/v2/tasks/{id}/comments/{commentId}", "GET /tasks/{id}/comments/{commentId}"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeRouteKey(input)).toBe(expected);
  });
});

describe("v2 router", () => {
  it("routes task get", async () => {
    const res = await handle(event("GET /api/v2/tasks/{id}", { id: "t1" }));
    expect(res.statusCode).toBe(200);
    expect(tasks.getTask).toHaveBeenCalledWith("t1");
  });

  it("routes task delete to 204", async () => {
    const res = await handle(event("DELETE /api/v2/tasks/{id}", { id: "t1" }));
    expect(res.statusCode).toBe(204);
  });

  it("distinguishes list comments from get task (same method, deeper path)", async () => {
    const res = await handle(event("GET /api/v2/tasks/{id}/comments", { id: "t1" }));
    expect(res.statusCode).toBe(200);
    expect(comments.listComments).toHaveBeenCalledWith("t1");
    expect(tasks.getTask).not.toHaveBeenCalled();
  });

  it("routes comment create with body", async () => {
    const res = await handle(event("POST /api/v2/tasks/{id}/comments", { id: "t1" }, { body: "hi" }));
    expect(res.statusCode).toBe(201);
    expect(comments.createComment).toHaveBeenCalledWith("t1", { body: "hi" });
  });

  it("routes comment get/update/delete with both ids", async () => {
    const params = { id: "t1", commentId: "c1" };
    await handle(event("GET /api/v2/tasks/{id}/comments/{commentId}", params));
    await handle(event("PUT /api/v2/tasks/{id}/comments/{commentId}", params, { body: "x" }));
    const del = await handle(event("DELETE /api/v2/tasks/{id}/comments/{commentId}", params));

    expect(comments.getComment).toHaveBeenCalledWith("t1", "c1");
    expect(comments.updateComment).toHaveBeenCalledWith("t1", "c1", { body: "x" });
    expect(del.statusCode).toBe(204);
  });

  it("returns 404 for an unknown route", async () => {
    const res = await handle(event("PATCH /api/v2/tasks/{id}", { id: "t1" }));
    expect(res.statusCode).toBe(404);
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { listTasks } from "./tasks-list.js";
import type { Task } from "./types.js";

vi.mock("./db.js", () => ({
  ddb: { send: vi.fn() },
  TABLE: "test-table",
}));

import { ddb } from "./db.js";
const mockSend = ddb.send as ReturnType<typeof vi.fn>;

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: "id-" + Math.random().toString(36).slice(2, 8),
  title: "Test",
  description: "",
  done: false,
  priority: "medium",
  dueDate: null,
  tags: [],
  createdAt: "2025-01-01T00:00:00Z",
  updatedAt: "2025-01-01T00:00:00Z",
  ...overrides,
});

beforeEach(() => {
  mockSend.mockReset();
});

describe("listTasks", () => {
  const tasks = [
    makeTask({ id: "a", title: "Alpha", priority: "high", done: true }),
    makeTask({ id: "b", title: "Beta", priority: "low", done: false }),
    makeTask({ id: "c", title: "Gamma", priority: "medium", done: false, tags: ["aws"] }),
  ];

  beforeEach(() => {
    mockSend.mockResolvedValue({ Items: tasks });
  });

  it("returns all tasks with count", async () => {
    const result = await listTasks();
    expect(result.count).toBe(3);
    expect(result.items).toHaveLength(3);
  });

  it("filters by done", async () => {
    const result = await listTasks({ done: "true" });
    expect(result.count).toBe(1);
    expect(result.items[0].id).toBe("a");
  });

  it("filters by priority", async () => {
    const result = await listTasks({ priority: "low" });
    expect(result.count).toBe(1);
    expect(result.items[0].id).toBe("b");
  });

  it("filters by search query", async () => {
    const result = await listTasks({ q: "lph" });
    expect(result.count).toBe(1);
    expect(result.items[0].id).toBe("a");
  });

  it("filters by tag", async () => {
    const result = await listTasks({ tag: "aws" });
    expect(result.count).toBe(1);
    expect(result.items[0].id).toBe("c");
  });

  it("limits results", async () => {
    const result = await listTasks({ limit: "2" });
    expect(result.count).toBe(2);
  });

  it("sorts by title ascending", async () => {
    const result = await listTasks({ sort: "title", order: "asc" });
    expect(result.items.map((t) => t.title)).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  it("sorts by title descending", async () => {
    const result = await listTasks({ sort: "title", order: "desc" });
    expect(result.items.map((t) => t.title)).toEqual(["Gamma", "Beta", "Alpha"]);
  });

  it("sorts by priority", async () => {
    const result = await listTasks({ sort: "priority", order: "asc" });
    expect(result.items.map((t) => t.priority)).toEqual(["low", "medium", "high"]);
  });

  it("handles pagination with ExclusiveStartKey", async () => {
    mockSend
      .mockResolvedValueOnce({ Items: tasks.slice(0, 2), LastEvaluatedKey: { id: "b" } })
      .mockResolvedValueOnce({ Items: [tasks[2]] });
    const result = await listTasks();
    expect(result.count).toBe(3);
    expect(mockSend).toHaveBeenCalledTimes(2);
  });
});

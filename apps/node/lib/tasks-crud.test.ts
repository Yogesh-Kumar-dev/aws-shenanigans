import { describe, it, expect, vi, beforeEach } from "vitest";
import { createTask, getTask, updateTask, deleteTask } from "./tasks-crud.js";
import { HttpError } from "./http.js";

vi.mock("./db.js", () => ({
  ddb: { send: vi.fn() },
  TABLE: "test-table",
  COMMENTS_TABLE: "test-comments",
}));

import { ddb } from "./db.js";
const mockSend = ddb.send as ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockSend.mockReset();
});

describe("createTask", () => {
  it("creates a task with valid body", async () => {
    mockSend.mockResolvedValue({});
    const task = await createTask({ title: "Test task" });
    expect(task.title).toBe("Test task");
    expect(task.id).toBeDefined();
    expect(task.done).toBe(false);
    expect(task.priority).toBe("medium");
    expect(task.createdAt).toBeDefined();
    expect(mockSend).toHaveBeenCalledOnce();
  });

  it("throws 400 if title is missing", async () => {
    await expect(createTask({})).rejects.toThrow(HttpError);
    await expect(createTask({})).rejects.toMatchObject({ statusCode: 400 });
  });

  it("throws 400 if title is empty string", async () => {
    await expect(createTask({ title: "  " })).rejects.toThrow(HttpError);
  });

  it("throws 400 for invalid priority", async () => {
    await expect(createTask({ title: "x", priority: "urgent" })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it("accepts valid priority", async () => {
    mockSend.mockResolvedValue({});
    const task = await createTask({ title: "x", priority: "high" });
    expect(task.priority).toBe("high");
  });
});

describe("getTask", () => {
  it("returns a task when found", async () => {
    const item = { id: "123", title: "found" };
    mockSend.mockResolvedValue({ Item: item });
    const task = await getTask("123");
    expect(task).toEqual(item);
  });

  it("throws 404 when not found", async () => {
    mockSend.mockResolvedValue({});
    await expect(getTask("missing")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("throws 400 if id is missing", async () => {
    await expect(getTask(undefined)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("updateTask", () => {
  it("updates and returns the task", async () => {
    mockSend.mockResolvedValue({ Attributes: { id: "1", title: "updated" } });
    const task = await updateTask("1", { title: "updated" });
    expect(task.title).toBe("updated");
  });

  it("throws 400 if no fields to update", async () => {
    await expect(updateTask("1", {})).rejects.toMatchObject({ statusCode: 400 });
  });

  it("throws 404 if task does not exist", async () => {
    const error = new Error("Conditional check failed");
    error.name = "ConditionalCheckFailedException";
    mockSend.mockRejectedValue(error);
    await expect(updateTask("1", { title: "x" })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("throws 400 for invalid priority", async () => {
    await expect(updateTask("1", { priority: "bad" })).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});

describe("deleteTask", () => {
  it("deletes successfully", async () => {
    mockSend.mockResolvedValue({});
    await deleteTask("1");
    // 1 DeleteCommand for the task + 1 QueryCommand for its comments (none).
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(mockSend.mock.calls[0][0].constructor.name).toBe("DeleteCommand");
    expect(mockSend.mock.calls[1][0].constructor.name).toBe("QueryCommand");
  });

  it("cascades to the task's comments", async () => {
    mockSend
      .mockResolvedValueOnce({}) // DeleteCommand (task)
      .mockResolvedValueOnce({
        Items: [
          { taskId: "1", commentId: "a" },
          { taskId: "1", commentId: "b" },
        ],
      }) // QueryCommand
      .mockResolvedValueOnce({}); // BatchWriteCommand
    await deleteTask("1");
    const batch = mockSend.mock.calls[2][0];
    expect(batch.constructor.name).toBe("BatchWriteCommand");
    expect(batch.input.RequestItems["test-comments"]).toHaveLength(2);
  });

  it("still succeeds if comment cleanup fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSend.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("throttled"));
    await expect(deleteTask("1")).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("throws 404 if task does not exist", async () => {
    const error = new Error("Conditional check failed");
    error.name = "ConditionalCheckFailedException";
    mockSend.mockRejectedValue(error);
    await expect(deleteTask("1")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("throws 400 if id is missing", async () => {
    await expect(deleteTask(undefined)).rejects.toMatchObject({ statusCode: 400 });
  });
});

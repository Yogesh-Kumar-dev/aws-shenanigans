import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createComment,
  deleteComment,
  getComment,
  listComments,
  MAX_BODY_LENGTH,
  updateComment,
} from "./comments.js";

vi.mock("./db.js", () => ({
  ddb: { send: vi.fn() },
  TABLE: "test-tasks",
  COMMENTS_TABLE: "test-comments",
}));

import { ddb } from "./db.js";
const mockSend = ddb.send as ReturnType<typeof vi.fn>;

const TASK = { Item: { id: "t1", title: "parent" } };

function conditionalFailure(): Error {
  const err = new Error("Conditional check failed");
  err.name = "ConditionalCheckFailedException";
  return err;
}

// Name of the DynamoDB command sent on the nth call.
const commandAt = (n: number) => mockSend.mock.calls[n][0].constructor.name;
const inputAt = (n: number) => mockSend.mock.calls[n][0].input;

beforeEach(() => {
  mockSend.mockReset();
});

describe("parent task check", () => {
  it.each([
    ["createComment", () => createComment("missing", { body: "hi" })],
    ["listComments", () => listComments("missing")],
    ["getComment", () => getComment("missing", "c1")],
    ["updateComment", () => updateComment("missing", "c1", { body: "hi" })],
    ["deleteComment", () => deleteComment("missing", "c1")],
  ])("%s returns 404 for a missing task and never touches comments", async (_name, call) => {
    mockSend.mockResolvedValueOnce({}); // GetCommand on tasks -> no Item
    await expect(call()).rejects.toMatchObject({
      statusCode: 404,
      message: "No task found for id missing",
    });
    expect(mockSend).toHaveBeenCalledOnce();
    expect(inputAt(0).TableName).toBe("test-tasks");
  });

  it("returns 400 when the task id is missing", async () => {
    await expect(listComments(undefined)).rejects.toMatchObject({ statusCode: 400 });
    expect(mockSend).not.toHaveBeenCalled();
  });
});

describe("createComment", () => {
  it("creates a comment under the task", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockResolvedValueOnce({});
    const c = await createComment("t1", { body: "  hello  ", author: "yogesh" });

    expect(c).toMatchObject({ taskId: "t1", body: "hello", author: "yogesh" });
    expect(c.commentId).toBeDefined();
    expect(c.createdAt).toBe(c.updatedAt);
    expect(commandAt(1)).toBe("PutCommand");
    expect(inputAt(1)).toMatchObject({ TableName: "test-comments", Item: c });
  });

  it("defaults author to anonymous", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockResolvedValueOnce({});
    const c = await createComment("t1", { body: "hi" });
    expect(c.author).toBe("anonymous");
  });

  it.each([
    ["missing", {}],
    ["blank", { body: "   " }],
    ["not a string", { body: 42 }],
    ["too long", { body: "x".repeat(MAX_BODY_LENGTH + 1) }],
    ["blank author", { body: "hi", author: " " }],
  ])("rejects a %s body/author with 400 before any DB call", async (_label, input) => {
    await expect(createComment("t1", input)).rejects.toMatchObject({ statusCode: 400 });
    expect(mockSend).not.toHaveBeenCalled();
  });
});

describe("listComments", () => {
  it("queries by partition key and sorts oldest first", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockResolvedValueOnce({
      Items: [
        { commentId: "b", createdAt: "2026-12-02T10:00:00.000Z" },
        { commentId: "a", createdAt: "2026-12-01T10:00:00.000Z" },
      ],
    });
    const result = await listComments("t1");

    expect(commandAt(1)).toBe("QueryCommand");
    expect(inputAt(1)).toMatchObject({
      TableName: "test-comments",
      KeyConditionExpression: "taskId = :taskId",
      ExpressionAttributeValues: { ":taskId": "t1" },
    });
    expect(result.count).toBe(2);
    expect(result.items.map((c) => c.commentId)).toEqual(["a", "b"]);
  });

  it("follows pagination", async () => {
    mockSend
      .mockResolvedValueOnce(TASK)
      .mockResolvedValueOnce({ Items: [{ createdAt: "1" }], LastEvaluatedKey: { k: 1 } })
      .mockResolvedValueOnce({ Items: [{ createdAt: "2" }] });
    const result = await listComments("t1");
    expect(result.count).toBe(2);
    expect(inputAt(2).ExclusiveStartKey).toEqual({ k: 1 });
  });

  it("returns an empty list for a task with no comments", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockResolvedValueOnce({ Items: [] });
    await expect(listComments("t1")).resolves.toEqual({ count: 0, items: [] });
  });
});

describe("getComment", () => {
  it("gets by composite key", async () => {
    const item = { taskId: "t1", commentId: "c1", body: "hi" };
    mockSend.mockResolvedValueOnce(TASK).mockResolvedValueOnce({ Item: item });
    await expect(getComment("t1", "c1")).resolves.toEqual(item);
    expect(inputAt(1).Key).toEqual({ taskId: "t1", commentId: "c1" });
  });

  it("returns 404 when the comment does not exist on that task", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockResolvedValueOnce({});
    await expect(getComment("t1", "nope")).rejects.toMatchObject({
      statusCode: 404,
      message: "No comment nope found on task t1",
    });
  });

  it("returns 400 when commentId is missing", async () => {
    await expect(getComment("t1", undefined)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("updateComment", () => {
  it("updates body and updatedAt with an existence condition", async () => {
    mockSend
      .mockResolvedValueOnce(TASK)
      .mockResolvedValueOnce({ Attributes: { commentId: "c1", body: "edited" } });
    const c = await updateComment("t1", "c1", { body: "edited" });

    expect(c.body).toBe("edited");
    expect(inputAt(1)).toMatchObject({
      Key: { taskId: "t1", commentId: "c1" },
      ConditionExpression: "attribute_exists(commentId)",
    });
  });

  it("returns 404 when the comment does not exist", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockRejectedValueOnce(conditionalFailure());
    await expect(updateComment("t1", "c1", { body: "x" })).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("rejects an empty body with 400", async () => {
    await expect(updateComment("t1", "c1", {})).rejects.toMatchObject({ statusCode: 400 });
  });

  it("rethrows unexpected errors", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockRejectedValueOnce(new Error("boom"));
    await expect(updateComment("t1", "c1", { body: "x" })).rejects.toThrow("boom");
  });
});

describe("deleteComment", () => {
  it("deletes by composite key", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockResolvedValueOnce({});
    await deleteComment("t1", "c1");
    expect(commandAt(1)).toBe("DeleteCommand");
    expect(inputAt(1).Key).toEqual({ taskId: "t1", commentId: "c1" });
  });

  it("returns 404 when the comment does not exist", async () => {
    mockSend.mockResolvedValueOnce(TASK).mockRejectedValueOnce(conditionalFailure());
    await expect(deleteComment("t1", "c1")).rejects.toMatchObject({ statusCode: 404 });
  });
});

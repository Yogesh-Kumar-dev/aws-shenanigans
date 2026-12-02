import { describe, it, expect, vi, beforeEach } from "vitest";
import { deleteCommentsForTask } from "./comments-cleanup.js";

vi.mock("./db.js", () => ({
  ddb: { send: vi.fn() },
  COMMENTS_TABLE: "test-comments",
}));

import { ddb } from "./db.js";
const mockSend = ddb.send as ReturnType<typeof vi.fn>;

const keys = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ taskId: "t1", commentId: `c${i}` }));

beforeEach(() => {
  mockSend.mockReset();
});

describe("deleteCommentsForTask", () => {
  it("does nothing when the task has no comments", async () => {
    mockSend.mockResolvedValueOnce({ Items: [] });
    await expect(deleteCommentsForTask("t1")).resolves.toBe(0);
    expect(mockSend).toHaveBeenCalledOnce();
  });

  it("splits deletes into batches of 25", async () => {
    mockSend.mockResolvedValueOnce({ Items: keys(30) }).mockResolvedValue({});
    await expect(deleteCommentsForTask("t1")).resolves.toBe(30);

    const batches = mockSend.mock.calls.slice(1).map((c) => c[0].input.RequestItems["test-comments"]);
    expect(batches.map((b) => b.length)).toEqual([25, 5]);
  });

  it("retries unprocessed items", async () => {
    const unprocessed = [{ DeleteRequest: { Key: { taskId: "t1", commentId: "c1" } } }];
    mockSend
      .mockResolvedValueOnce({ Items: keys(2) })
      .mockResolvedValueOnce({ UnprocessedItems: { "test-comments": unprocessed } })
      .mockResolvedValueOnce({});
    await deleteCommentsForTask("t1");

    expect(mockSend).toHaveBeenCalledTimes(3);
    expect(mockSend.mock.calls[2][0].input.RequestItems["test-comments"]).toEqual(unprocessed);
  });

  it("paginates the key query", async () => {
    mockSend
      .mockResolvedValueOnce({ Items: keys(1), LastEvaluatedKey: { k: 1 } })
      .mockResolvedValueOnce({ Items: keys(1) })
      .mockResolvedValue({});
    await expect(deleteCommentsForTask("t1")).resolves.toBe(2);
    expect(mockSend.mock.calls[1][0].input.ExclusiveStartKey).toEqual({ k: 1 });
  });
});

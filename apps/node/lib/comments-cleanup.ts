// Cascade delete: remove every comment that belongs to a task.
//
// Lives in its own module (depending only on db.js) so tasks-crud.ts can call it
// without importing comments.ts, which itself imports tasks-crud.ts for the
// parent-exists check. That keeps the import graph acyclic.
import { BatchWriteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

import { COMMENTS_TABLE, ddb } from "./db.js";

// DynamoDB caps BatchWriteItem at 25 requests per call.
const BATCH_SIZE = 25;
const MAX_RETRIES = 5;

type CommentKey = { taskId: string; commentId: string };

// Query only the key attributes of every comment under one task (paginated).
async function queryCommentKeys(taskId: string): Promise<CommentKey[]> {
  const keys: CommentKey[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await ddb.send(
      new QueryCommand({
        TableName: COMMENTS_TABLE,
        KeyConditionExpression: "taskId = :taskId",
        ExpressionAttributeValues: { ":taskId": taskId },
        ProjectionExpression: "taskId, commentId",
        ExclusiveStartKey,
      }),
    );
    keys.push(...((page.Items as CommentKey[]) ?? []));
    ExclusiveStartKey = page.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (ExclusiveStartKey);
  return keys;
}

// Delete one chunk of <=25 keys, retrying anything DynamoDB reports as
// unprocessed (throttling) with a small exponential backoff.
async function deleteChunk(keys: CommentKey[]): Promise<void> {
  let requests = keys.map((Key) => ({ DeleteRequest: { Key } }));
  for (let attempt = 0; requests.length > 0; attempt++) {
    if (attempt > MAX_RETRIES) {
      throw new Error(`Failed to delete ${requests.length} comments after ${MAX_RETRIES} retries`);
    }
    if (attempt > 0) await new Promise((r) => setTimeout(r, 50 * 2 ** attempt));
    const { UnprocessedItems } = await ddb.send(
      new BatchWriteCommand({ RequestItems: { [COMMENTS_TABLE]: requests } }),
    );
    requests = (UnprocessedItems?.[COMMENTS_TABLE] ?? []) as typeof requests;
  }
}

// Returns how many comments were deleted.
export async function deleteCommentsForTask(taskId: string): Promise<number> {
  const keys = await queryCommentKeys(taskId);
  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    await deleteChunk(keys.slice(i, i + BATCH_SIZE));
  }
  return keys.length;
}

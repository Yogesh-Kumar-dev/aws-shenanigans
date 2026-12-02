// Comments: a child resource nested one level under tasks.
//
//   /tasks/{id}/comments
//   /tasks/{id}/comments/{commentId}
//
// Storage: a separate table with partition key `taskId` and sort key
// `commentId`. All comments for a task share a partition, so listing them is a
// single `Query` (not a `Scan` of the whole table like tasks use).
//
// Every operation first checks that the parent task exists, so a missing task
// returns "No task found" (404) instead of an empty list or a misleading
// "No comment found".
import { randomUUID } from "node:crypto";
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

import { COMMENTS_TABLE, ddb } from "./db.js";
import { HttpError } from "./http.js";
import { getTask } from "./tasks-crud.js";
import type { Comment, CommentListResult } from "./types.js";

export const MAX_BODY_LENGTH = 2000;

function requireId(value: string | undefined, name: string): string {
  if (!value) throw new HttpError(400, `Path parameter \`${name}\` is required`);
  return value;
}

function validateBody(body: unknown): string {
  if (typeof body !== "string" || body.trim() === "") {
    throw new HttpError(400, "`body` is required and must be a non-empty string");
  }
  if (body.length > MAX_BODY_LENGTH) {
    throw new HttpError(400, `\`body\` must be at most ${MAX_BODY_LENGTH} characters`);
  }
  return body.trim();
}

function validateAuthor(author: unknown): string {
  if (author === undefined) return "anonymous";
  if (typeof author !== "string" || author.trim() === "") {
    throw new HttpError(400, "`author` must be a non-empty string when provided");
  }
  return author.trim();
}

function throwCommentNotFound(taskId: string, commentId: string): never {
  throw new HttpError(404, `No comment ${commentId} found on task ${taskId}`);
}

function isConditionalFailure(err: unknown): boolean {
  return err instanceof Error && err.name === "ConditionalCheckFailedException";
}

// Parent check. Reuses getTask so the 404 message matches the task routes.
async function assertTaskExists(taskId: string | undefined): Promise<string> {
  const id = requireId(taskId, "id");
  await getTask(id);
  return id;
}

export async function createComment(
  taskId: string | undefined,
  input: Record<string, unknown>,
): Promise<Comment> {
  const body = validateBody(input.body);
  const author = validateAuthor(input.author);
  const id = await assertTaskExists(taskId);

  const now = new Date().toISOString();
  const comment: Comment = {
    taskId: id,
    commentId: randomUUID(),
    body,
    author,
    createdAt: now,
    updatedAt: now,
  };
  await ddb.send(new PutCommand({ TableName: COMMENTS_TABLE, Item: comment }));
  return comment;
}

export async function listComments(taskId: string | undefined): Promise<CommentListResult> {
  const id = await assertTaskExists(taskId);

  const items: Comment[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await ddb.send(
      new QueryCommand({
        TableName: COMMENTS_TABLE,
        KeyConditionExpression: "taskId = :taskId",
        ExpressionAttributeValues: { ":taskId": id },
        ExclusiveStartKey,
      }),
    );
    items.push(...((page.Items as Comment[]) ?? []));
    ExclusiveStartKey = page.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (ExclusiveStartKey);

  // commentId is a random UUID, so the sort key order is not chronological.
  // Sort oldest-first in memory.
  items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { count: items.length, items };
}

export async function getComment(
  taskId: string | undefined,
  commentId: string | undefined,
): Promise<Comment> {
  const cId = requireId(commentId, "commentId");
  const id = await assertTaskExists(taskId);

  const { Item } = await ddb.send(
    new GetCommand({ TableName: COMMENTS_TABLE, Key: { taskId: id, commentId: cId } }),
  );
  if (!Item) throwCommentNotFound(id, cId);
  return Item as Comment;
}

export async function updateComment(
  taskId: string | undefined,
  commentId: string | undefined,
  input: Record<string, unknown>,
): Promise<Comment> {
  const cId = requireId(commentId, "commentId");
  const body = validateBody(input.body);
  const id = await assertTaskExists(taskId);

  try {
    const { Attributes } = await ddb.send(
      new UpdateCommand({
        TableName: COMMENTS_TABLE,
        Key: { taskId: id, commentId: cId },
        UpdateExpression: "SET #body = :body, #updatedAt = :updatedAt",
        ExpressionAttributeNames: { "#body": "body", "#updatedAt": "updatedAt" },
        ExpressionAttributeValues: { ":body": body, ":updatedAt": new Date().toISOString() },
        ConditionExpression: "attribute_exists(commentId)",
        ReturnValues: "ALL_NEW",
      }),
    );
    return Attributes as Comment;
  } catch (err: unknown) {
    if (isConditionalFailure(err)) throwCommentNotFound(id, cId);
    throw err;
  }
}

export async function deleteComment(
  taskId: string | undefined,
  commentId: string | undefined,
): Promise<void> {
  const cId = requireId(commentId, "commentId");
  const id = await assertTaskExists(taskId);

  try {
    await ddb.send(
      new DeleteCommand({
        TableName: COMMENTS_TABLE,
        Key: { taskId: id, commentId: cId },
        ConditionExpression: "attribute_exists(commentId)",
      }),
    );
  } catch (err: unknown) {
    if (isConditionalFailure(err)) throwCommentNotFound(id, cId);
    throw err;
  }
}

// Core task CRUD operations (create, get, update, delete).
import { randomUUID } from "node:crypto";
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

import { deleteCommentsForTask } from "./comments-cleanup.js";
import { ddb, TABLE } from "./db.js";
import { HttpError } from "./http.js";
import type { Priority, Task } from "./types.js";

const PRIORITIES: Priority[] = ["low", "medium", "high"];
const WRITABLE = ["title", "description", "done", "priority", "dueDate", "tags"];

function validatePriority(priority: unknown): void {
  if (priority !== undefined && !PRIORITIES.includes(priority as Priority)) {
    throw new HttpError(400, `\`priority\` must be one of ${PRIORITIES.join(", ")}`);
  }
}

function buildUpdateExpression(body: Record<string, unknown>) {
  const sets = ["#updatedAt = :updatedAt"];
  const names: Record<string, string> = { "#updatedAt": "updatedAt" };
  const values: Record<string, unknown> = { ":updatedAt": new Date().toISOString() };

  for (const field of WRITABLE) {
    if (body[field] !== undefined) {
      sets.push(`#${field} = :${field}`);
      names[`#${field}`] = field;
      values[`:${field}`] = body[field];
    }
  }

  return { sets, names, values };
}

function throwNotFound(id: string): never {
  throw new HttpError(404, `No task found for id ${id}`);
}

function handleConditionalError(err: unknown, id: string): never {
  if (err instanceof Error && err.name === "ConditionalCheckFailedException") {
    throwNotFound(id);
  }
  throw err;
}

function buildTask(body: Record<string, unknown>, now: string): Task {
  return {
    id: randomUUID(),
    title: (body.title as string).trim(),
    description: (body.description as string) ?? "",
    done: body.done === true,
    priority: (body.priority as Priority) ?? "medium",
    dueDate: (body.dueDate as string) ?? null,
    tags: Array.isArray(body.tags) ? (body.tags as string[]) : [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function createTask(body: Record<string, unknown>): Promise<Task> {
  if (typeof body.title !== "string" || body.title.trim() === "") {
    throw new HttpError(400, "`title` is required and must be a non-empty string");
  }
  validatePriority(body.priority);

  const task = buildTask(body, new Date().toISOString());
  await ddb.send(new PutCommand({ TableName: TABLE, Item: task }));
  return task;
}

export async function getTask(id: string | undefined): Promise<Task> {
  if (!id) throw new HttpError(400, "Path parameter `id` is required");

  const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: { id } }));
  if (!Item) throwNotFound(id);
  return Item as Task;
}

export async function updateTask(id: string | undefined, body: Record<string, unknown>): Promise<Task> {
  if (!id) throw new HttpError(400, "Path parameter `id` is required");
  validatePriority(body.priority);

  const { sets, names, values } = buildUpdateExpression(body);

  if (sets.length === 1) {
    throw new HttpError(400, `Provide at least one field to update: ${WRITABLE.join(", ")}`);
  }

  try {
    const { Attributes } = await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { id },
        UpdateExpression: `SET ${sets.join(", ")}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ConditionExpression: "attribute_exists(id)",
        ReturnValues: "ALL_NEW",
      }),
    );
    return Attributes as Task;
  } catch (err: unknown) {
    handleConditionalError(err, id);
  }
}

export async function deleteTask(id: string | undefined): Promise<void> {
  if (!id) throw new HttpError(400, "Path parameter `id` is required");

  try {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { id },
        ConditionExpression: "attribute_exists(id)",
      }),
    );
  } catch (err: unknown) {
    handleConditionalError(err, id);
  }

  // Cascade to child comments. The task is deleted first: if cleanup then
  // fails, the leftover comments are unreachable (every comment route checks
  // the parent exists) rather than the task surviving with its comments gone.
  try {
    await deleteCommentsForTask(id);
  } catch (err: unknown) {
    console.error(`Task ${id} deleted but comment cleanup failed:`, err);
  }
}

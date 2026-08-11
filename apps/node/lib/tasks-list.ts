// Task list, filtering, sorting, and pagination.
import { ScanCommand } from "@aws-sdk/lib-dynamodb";

import { ddb, TABLE } from "./db.js";
import type { ListQuery, ListResult, Priority, Task } from "./types.js";

const PRIORITY_RANK: Record<Priority, number> = { low: 0, medium: 1, high: 2 };

async function scanAll(): Promise<Task[]> {
  const items: Task[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await ddb.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey }));
    items.push(...((page.Items as Task[]) ?? []));
    ExclusiveStartKey = page.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (ExclusiveStartKey);
  return items;
}

type FilterFn = (task: Task) => boolean;

function filterByDone(q: ListQuery): FilterFn | null {
  if (q.done !== "true" && q.done !== "false") return null;
  const wanted = q.done === "true";
  return (t) => Boolean(t.done) === wanted;
}

function filterByPriority(q: ListQuery): FilterFn | null {
  if (!q.priority) return null;
  return (t) => t.priority === q.priority;
}

function filterBySearch(q: ListQuery): FilterFn | null {
  if (!q.q) return null;
  const needle = q.q.toLowerCase();
  return (t) =>
    (t.title ?? "").toLowerCase().includes(needle) ||
    (t.description ?? "").toLowerCase().includes(needle);
}

function filterByTag(q: ListQuery): FilterFn | null {
  if (!q.tag) return null;
  return (t) => Array.isArray(t.tags) && t.tags.includes(q.tag!);
}

function filterByDueBefore(q: ListQuery): FilterFn | null {
  if (!q.dueBefore) return null;
  return (t) => Boolean(t.dueDate && t.dueDate < q.dueBefore!);
}

function filterByDueAfter(q: ListQuery): FilterFn | null {
  if (!q.dueAfter) return null;
  return (t) => Boolean(t.dueDate && t.dueDate >= q.dueAfter!);
}

function buildFilters(q: ListQuery): FilterFn[] {
  return [
    filterByDone(q),
    filterByPriority(q),
    filterBySearch(q),
    filterByTag(q),
    filterByDueBefore(q),
    filterByDueAfter(q),
  ].filter((f): f is FilterFn => f !== null);
}

function hasFilterParams(q: ListQuery): boolean {
  return Boolean(q.done || q.priority || q.q || q.tag || q.dueBefore || q.dueAfter);
}

function applyFilters(items: Task[], q: ListQuery): Task[] {
  if (!hasFilterParams(q)) return items;
  const filters = buildFilters(q);
  return items.filter((t) => filters.every((f) => f(t)));
}

function getSortValue(task: Task, sort: string): string | number {
  if (sort === "priority") return PRIORITY_RANK[task.priority] ?? -1;
  return task[sort as keyof Task] as string | number;
}

function sortItems(items: Task[], sort = "createdAt", order = "asc"): Task[] {
  const dir = order === "desc" ? -1 : 1;
  return [...items].sort((a, b) => {
    const av = getSortValue(a, sort);
    const bv = getSortValue(b, sort);
    if (av === bv) return 0;
    if (av === undefined || av === null) return 1;
    if (bv === undefined || bv === null) return -1;
    return av < bv ? -dir : dir;
  });
}

export async function listTasks(query: ListQuery = {}): Promise<ListResult> {
  let items = await scanAll();
  items = applyFilters(items, query);
  if (query.sort || query.order) {
    items = sortItems(items, query.sort, query.order);
  }

  const limit = Number.parseInt(query.limit ?? "", 10);
  if (Number.isInteger(limit) && limit > 0) {
    items = items.slice(0, limit);
  }

  return { count: items.length, items };
}

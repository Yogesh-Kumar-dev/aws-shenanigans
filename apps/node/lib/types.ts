export type Priority = "low" | "medium" | "high";

export interface Task {
  id: string;
  title: string;
  description: string;
  done: boolean;
  priority: Priority;
  dueDate: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ListQuery {
  done?: string;
  priority?: string;
  q?: string;
  tag?: string;
  dueBefore?: string;
  dueAfter?: string;
  sort?: string;
  order?: string;
  limit?: string;
}

export interface ListResult {
  count: number;
  items: Task[];
}

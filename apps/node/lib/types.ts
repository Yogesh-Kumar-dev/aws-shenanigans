import type { z } from "zod";
import type {
  PrioritySchema,
  TaskSchema,
  TaskInputSchema,
  TaskUpdateSchema,
  ListQuerySchema,
  ListResultSchema,
  CommentSchema,
  CommentListResultSchema,
} from "./openapi.js";

export type Priority = z.infer<typeof PrioritySchema>;
export type Task = z.infer<typeof TaskSchema>;
export type TaskInput = z.infer<typeof TaskInputSchema>;
export type TaskUpdate = z.infer<typeof TaskUpdateSchema>;
export type ListQuery = z.infer<typeof ListQuerySchema>;
export type ListResult = z.infer<typeof ListResultSchema>;
export type Comment = z.infer<typeof CommentSchema>;
export type CommentListResult = z.infer<typeof CommentListResultSchema>;

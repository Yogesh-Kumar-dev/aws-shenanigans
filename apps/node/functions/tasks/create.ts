// POST /tasks — create a task.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { handler, json, parseBody } from "../../lib/http.js";
import { createTask } from "../../lib/tasks-crud.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const task = await createTask(parseBody(event));
    return json(201, task);
  },
);

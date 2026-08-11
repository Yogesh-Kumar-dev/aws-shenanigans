// PUT /tasks/{id} — update writable fields of an existing task.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { handler, json, parseBody } from "../../lib/http.js";
import { updateTask } from "../../lib/tasks-crud.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const task = await updateTask(event.pathParameters?.id, parseBody(event));
    return json(200, task);
  },
);

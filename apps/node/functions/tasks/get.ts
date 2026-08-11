// GET /tasks/{id} — fetch a single task by id.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { handler, json } from "../../lib/http.js";
import { getTask } from "../../lib/tasks-crud.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const task = await getTask(event.pathParameters?.id);
    return json(200, task);
  },
);

// GET /tasks — list tasks with optional filters, sorting, and a limit.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { handler, json } from "../../lib/http.js";
import { listTasks } from "../../lib/tasks-list.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const result = await listTasks(event.queryStringParameters ?? {});
    return json(200, result);
  },
);

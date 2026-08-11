// DELETE /tasks/{id} — delete a task, returning 404 if it did not exist.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { handler } from "../../lib/http.js";
import { deleteTask } from "../../lib/tasks-crud.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    await deleteTask(event.pathParameters?.id);
    return { statusCode: 204, body: "" };
  },
);

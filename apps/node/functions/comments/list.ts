// GET /tasks/{id}/comments — list a task's comments, oldest first.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { listComments } from "../../lib/comments.js";
import { handler, json } from "../../lib/http.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    return json(200, await listComments(event.pathParameters?.id));
  },
);

// POST /tasks/{id}/comments — add a comment to a task.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { createComment } from "../../lib/comments.js";
import { handler, json, parseBody } from "../../lib/http.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const comment = await createComment(event.pathParameters?.id, parseBody(event));
    return json(201, comment);
  },
);

// GET /tasks/{id}/comments/{commentId} — fetch one comment.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { getComment } from "../../lib/comments.js";
import { handler, json } from "../../lib/http.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const { id, commentId } = event.pathParameters ?? {};
    return json(200, await getComment(id, commentId));
  },
);

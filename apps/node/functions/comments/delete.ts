// DELETE /tasks/{id}/comments/{commentId} — delete one comment.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { deleteComment } from "../../lib/comments.js";
import { handler } from "../../lib/http.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const { id, commentId } = event.pathParameters ?? {};
    await deleteComment(id, commentId);
    return { statusCode: 204, body: "" };
  },
);

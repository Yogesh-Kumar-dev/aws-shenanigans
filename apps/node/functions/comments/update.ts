// PUT /tasks/{id}/comments/{commentId} — edit a comment's body.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";
import { updateComment } from "../../lib/comments.js";
import { handler, json, parseBody } from "../../lib/http.js";

export const handle: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> = handler(
  async (event: APIGatewayProxyEventV2) => {
    const { id, commentId } = event.pathParameters ?? {};
    return json(200, await updateComment(id, commentId, parseBody(event)));
  },
);

// HTTP API Lambda authorizer (payload v2, simple responses).
//
// API Gateway calls this before every protected route and only invokes the
// route's Lambda when we return { isAuthorized: true }. Requests without the
// x-api-key header never reach this function: API Gateway answers 401 itself
// because the header is the authorizer's identity source. A wrong key gets 403.
//
// Fails closed: any error (SSM down, parameter missing) denies the request.
import type { APIGatewayRequestAuthorizerEventV2 } from "aws-lambda";
import { isValidApiKey } from "../../lib/authorizer.js";

type SimpleResponse = { isAuthorized: boolean };

export async function handle(event: APIGatewayRequestAuthorizerEventV2): Promise<SimpleResponse> {
  try {
    // HTTP API lower-cases header names.
    return { isAuthorized: await isValidApiKey(event.headers?.["x-api-key"]) };
  } catch (err: unknown) {
    console.error("Authorizer failed, denying request:", err);
    return { isAuthorized: false };
  }
}

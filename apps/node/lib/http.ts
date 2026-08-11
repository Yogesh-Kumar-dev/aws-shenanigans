// Small helpers for API Gateway (HTTP API v2) Lambda responses.
import type { APIGatewayProxyEventV2, APIGatewayProxyResult } from "aws-lambda";

// Throw this from a handler to return a specific 4xx with a message.
export class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

// Build a JSON response.
export function json(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

// Parse a JSON request body, tolerating empty bodies. Throws HttpError(400)
// on malformed JSON so callers don't each repeat the try/catch.
export function parseBody(event: APIGatewayProxyEventV2): Record<string, unknown> {
  if (!event.body) return {};
  try {
    return JSON.parse(event.body) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Request body must be valid JSON");
  }
}

// Wrap a handler so thrown HttpErrors become their status code and any other
// error becomes a 500. Keeps each CRUD handler focused on the happy path.
export function handler(
  fn: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult>,
): (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResult> {
  return async (event: APIGatewayProxyEventV2) => {
    try {
      return await fn(event);
    } catch (err: unknown) {
      if (err instanceof HttpError) {
        return json(err.statusCode, { message: err.message });
      }
      console.error("Unhandled error:", err);
      return json(500, { message: "Internal server error" });
    }
  };
}

import { readFileSync } from "node:fs";
import type { APIGatewayProxyResult } from "aws-lambda";

const spec = JSON.parse(readFileSync(new URL("../../../../openapi.json", import.meta.url), "utf-8"));

export async function handle(): Promise<APIGatewayProxyResult> {
  return {
    statusCode: 200,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(spec),
  };
}

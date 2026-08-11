import { describe, it, expect, vi } from "vitest";
import { HttpError, json, parseBody, handler } from "./http.js";
import type { APIGatewayProxyEventV2 } from "aws-lambda";

describe("HttpError", () => {
  it("stores statusCode and message", () => {
    const err = new HttpError(404, "not found");
    expect(err.statusCode).toBe(404);
    expect(err.message).toBe("not found");
    expect(err).toBeInstanceOf(Error);
  });
});

describe("json", () => {
  it("builds a JSON response", () => {
    const res = json(200, { ok: true });
    expect(res).toEqual({
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: '{"ok":true}',
    });
  });

  it("handles null body", () => {
    const res = json(204, null);
    expect(res.body).toBe("null");
  });
});

describe("parseBody", () => {
  const event = (body?: string) =>
    ({ body }) as unknown as APIGatewayProxyEventV2;

  it("returns empty object for no body", () => {
    expect(parseBody(event())).toEqual({});
  });

  it("parses valid JSON", () => {
    expect(parseBody(event('{"a":1}'))).toEqual({ a: 1 });
  });

  it("throws HttpError(400) for invalid JSON", () => {
    expect(() => parseBody(event("not json"))).toThrow(HttpError);
    try {
      parseBody(event("not json"));
    } catch (err) {
      expect((err as HttpError).statusCode).toBe(400);
    }
  });
});

describe("handler", () => {
  const event = {} as APIGatewayProxyEventV2;

  it("returns result from wrapped function", async () => {
    const fn = handler(async () => json(200, "ok"));
    const res = await fn(event);
    expect(res.statusCode).toBe(200);
  });

  it("catches HttpError and returns its status", async () => {
    const fn = handler(async () => {
      throw new HttpError(403, "forbidden");
    });
    const res = await fn(event);
    expect(res.statusCode).toBe(403);
    expect(JSON.parse(res.body)).toEqual({ message: "forbidden" });
  });

  it("catches unknown errors and returns 500", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fn = handler(async () => {
      throw new Error("boom");
    });
    const res = await fn(event);
    expect(res.statusCode).toBe(500);
    consoleSpy.mockRestore();
  });
});

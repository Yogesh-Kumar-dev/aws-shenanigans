import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockSend } = vi.hoisted(() => ({ mockSend: vi.fn() }));

vi.mock("@aws-sdk/client-ssm", () => ({
  SSMClient: vi.fn(function () {
    return { send: mockSend };
  }),
  GetParameterCommand: vi.fn(function (input: unknown) {
    return { input };
  }),
}));

import { isValidApiKey, KEY_CACHE_MS, resetKeyCache } from "./authorizer.js";
import { handle } from "../functions/auth/authorizer.js";
import type { APIGatewayRequestAuthorizerEventV2 } from "aws-lambda";

const ssmReturns = (value: string | undefined) =>
  mockSend.mockResolvedValue({ Parameter: value === undefined ? undefined : { Value: value } });

const event = (headers?: Record<string, string>) =>
  ({ headers }) as unknown as APIGatewayRequestAuthorizerEventV2;

beforeEach(() => {
  mockSend.mockReset();
  resetKeyCache();
  vi.stubEnv("API_KEY_PARAM", "/crud-api/test/api-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("isValidApiKey", () => {
  it("accepts the right key and reads SSM with decryption", async () => {
    ssmReturns("s3cret");
    await expect(isValidApiKey("s3cret")).resolves.toBe(true);
    expect(mockSend.mock.calls[0][0].input).toEqual({
      Name: "/crud-api/test/api-key",
      WithDecryption: true,
    });
  });

  it.each([["wrong"], ["s3cre"], ["s3cret "], [""]])("rejects %j", async (key) => {
    ssmReturns("s3cret");
    await expect(isValidApiKey(key)).resolves.toBe(false);
  });

  it("rejects a missing key without calling SSM", async () => {
    await expect(isValidApiKey(undefined)).resolves.toBe(false);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("accepts any of several comma-separated keys (rotation)", async () => {
    ssmReturns("old-key, new-key");
    await expect(isValidApiKey("old-key")).resolves.toBe(true);
    await expect(isValidApiKey("new-key")).resolves.toBe(true);
    await expect(isValidApiKey("other")).resolves.toBe(false);
  });

  it("caches keys and re-reads SSM after the TTL", async () => {
    vi.useFakeTimers();
    ssmReturns("s3cret");
    await isValidApiKey("s3cret");
    await isValidApiKey("s3cret");
    expect(mockSend).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(KEY_CACHE_MS + 1);
    await isValidApiKey("s3cret");
    expect(mockSend).toHaveBeenCalledTimes(2);
  });

  it("throws when the parameter is empty", async () => {
    ssmReturns(" , ");
    await expect(isValidApiKey("x")).rejects.toThrow(/holds no API keys/);
  });

  it("throws when API_KEY_PARAM is not set", async () => {
    vi.stubEnv("API_KEY_PARAM", "");
    await expect(isValidApiKey("x")).rejects.toThrow(/API_KEY_PARAM/);
  });
});

describe("authorizer handler", () => {
  it("allows a valid x-api-key header", async () => {
    ssmReturns("s3cret");
    await expect(handle(event({ "x-api-key": "s3cret" }))).resolves.toEqual({ isAuthorized: true });
  });

  it("denies a wrong key", async () => {
    ssmReturns("s3cret");
    await expect(handle(event({ "x-api-key": "nope" }))).resolves.toEqual({ isAuthorized: false });
  });

  it("denies when there are no headers", async () => {
    await expect(handle(event())).resolves.toEqual({ isAuthorized: false });
  });

  it("fails closed when SSM errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSend.mockRejectedValue(new Error("AccessDenied"));
    await expect(handle(event({ "x-api-key": "s3cret" }))).resolves.toEqual({ isAuthorized: false });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

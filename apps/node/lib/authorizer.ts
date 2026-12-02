// API key check for the HTTP API Lambda authorizer.
//
// The expected key lives in SSM Parameter Store as a SecureString. It may hold
// several comma-separated keys so you can rotate without downtime: add the new
// key next to the old one, move clients over, then remove the old key.
import { timingSafeEqual } from "node:crypto";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";

const ssm = new SSMClient({});

// Re-read SSM at most every 5 minutes per warm container.
export const KEY_CACHE_MS = 5 * 60_000;

let cache: { keys: string[]; at: number } | undefined;

export function resetKeyCache(): void {
  cache = undefined;
}

async function loadKeys(): Promise<string[]> {
  if (cache && Date.now() - cache.at < KEY_CACHE_MS) return cache.keys;

  const name = process.env.API_KEY_PARAM;
  if (!name) throw new Error("API_KEY_PARAM is not set");

  const { Parameter } = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
  const keys = (Parameter?.Value ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  if (keys.length === 0) throw new Error(`SSM parameter ${name} holds no API keys`);

  cache = { keys, at: Date.now() };
  return keys;
}

// Constant-time comparison so response timing doesn't reveal how much of a
// guessed key was right. timingSafeEqual needs equal lengths, so check that first.
function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function isValidApiKey(provided: string | undefined): Promise<boolean> {
  if (!provided) return false;
  const keys = await loadKeys();
  // Check every key (no early exit) so timing doesn't reveal which one matched.
  return keys.reduce((ok, key) => safeEqual(provided, key) || ok, false);
}

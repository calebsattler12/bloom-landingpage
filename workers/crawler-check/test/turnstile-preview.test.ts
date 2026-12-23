import { describe, expect, it } from "vitest";
import {
  hostnameAllowed,
  isTestingKeyResult,
  verifyTurnstile,
} from "../src/turnstile";
import type { Env } from "../src/types";

function env(partial: Partial<Env> = {}): Env {
  return {
    CRAWLER_CACHE: {} as KVNamespace,
    IP_RATE_LIMITER: { limit: async () => ({ success: true }) },
    DOMAIN_RATE_LIMITER: { limit: async () => ({ success: true }) },
    BYPASS_CACHE_LIMITER: { limit: async () => ({ success: true }) },
    TURNSTILE_SECRET: "1x0000000000000000000000000000000AA",
    ALLOW_VERCEL_PREVIEW_CORS: "true",
    ...partial,
  };
}

describe("preview Turnstile test-key acceptance", () => {
  it("requires metadata.result_with_testing_key; hostname example.com alone is not enough", () => {
    expect(isTestingKeyResult({ hostname: "example.com" })).toBe(false);
    expect(
      isTestingKeyResult({ metadata: { result_with_testing_key: true }, hostname: "example.com" })
    ).toBe(true);
    expect(isTestingKeyResult({ hostname: "www.runbloom.ai" })).toBe(false);
  });

  it("does not allow example.com via hostname allowlist", () => {
    expect(hostnameAllowed("example.com", env({ ALLOW_VERCEL_PREVIEW_CORS: "true" }))).toBe(false);
    expect(hostnameAllowed("www.runbloom.ai", env())).toBe(true);
  });

  it("accepts Cloudflare test-key siteverify in preview when the flag is set", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          action: "crawler-check",
          hostname: "example.com",
          metadata: { result_with_testing_key: true },
        }),
        { status: 200 }
      );

    const result = await verifyTurnstile(env(), {
      token: "xxxx",
      action: "crawler-check",
      fetchImpl,
    });
    expect(result.ok).toBe(true);
  });

  it("rejects example.com in preview when the testing-key flag is missing", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          action: "crawler-check",
          hostname: "example.com",
        }),
        { status: 200 }
      );

    const result = await verifyTurnstile(env(), {
      token: "xxxx",
      action: "crawler-check",
      fetchImpl,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects testing-key results in production", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          action: "crawler-check",
          hostname: "example.com",
          metadata: { result_with_testing_key: true },
        }),
        { status: 200 }
      );

    const result = await verifyTurnstile(
      env({ ALLOW_VERCEL_PREVIEW_CORS: "false" }),
      { token: "xxxx", action: "crawler-check", fetchImpl }
    );
    expect(result.ok).toBe(false);
  });
});

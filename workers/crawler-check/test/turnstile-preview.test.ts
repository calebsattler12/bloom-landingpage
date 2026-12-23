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
  it("treats example.com and result_with_testing_key as testing-key results", () => {
    expect(isTestingKeyResult({ hostname: "example.com" })).toBe(true);
    expect(
      isTestingKeyResult({ metadata: { result_with_testing_key: true }, hostname: "evil.com" })
    ).toBe(true);
    expect(isTestingKeyResult({ hostname: "www.runbloom.ai" })).toBe(false);
  });

  it("allows example.com only in preview mode", () => {
    expect(hostnameAllowed("example.com", env({ ALLOW_VERCEL_PREVIEW_CORS: "true" }))).toBe(true);
    expect(hostnameAllowed("example.com", env({ ALLOW_VERCEL_PREVIEW_CORS: "false" }))).toBe(false);
  });

  it("accepts Cloudflare test-key siteverify in preview", async () => {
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

  it("rejects example.com hostname in production even when success is true", async () => {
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

import type { Env } from "./types";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function expectedHostnames(env: Env): Set<string> {
  const set = new Set(["www.runbloom.ai", "runbloom.ai"]);
  if (env.ALLOW_VERCEL_PREVIEW_CORS === "true") {
    // Preview hostnames are validated loosely: any *.vercel.app under Bloom preview patterns.
    set.add("localhost");
  }
  return set;
}

export function isPreviewMode(env: Env): boolean {
  return env.ALLOW_VERCEL_PREVIEW_CORS === "true";
}

/** Cloudflare always-pass test keys report hostname example.com and metadata.result_with_testing_key. */
export function isTestingKeyResult(data: {
  hostname?: string;
  metadata?: { result_with_testing_key?: boolean };
}): boolean {
  if (data.metadata?.result_with_testing_key === true) return true;
  return String(data.hostname || "").toLowerCase() === "example.com";
}

export function hostnameAllowed(hostname: string, env: Env): boolean {
  const expected = expectedHostnames(env);
  if (expected.has(hostname)) return true;
  if (isPreviewMode(env)) {
    if (/^bloom-landing.*\.vercel\.app$/i.test(hostname)) return true;
    if (/^.+-calebsattler12s-projects\.vercel\.app$/i.test(hostname)) return true;
    // Preview-only: Cloudflare Turnstile test-key siteverify responses.
    if (hostname.toLowerCase() === "example.com") return true;
  }
  return false;
}

export async function verifyTurnstile(
  env: Env,
  opts: { token: string; action: string; remoteip?: string; fetchImpl?: typeof fetch }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const secret = String(env.TURNSTILE_SECRET || "").trim();
  if (!secret) {
    // Fail closed unless explicitly running with preview CORS (local/preview).
    if (isPreviewMode(env)) return { ok: true };
    return { ok: false, error: "Verification failed. Please retry." };
  }

  const token = String(opts.token || "").trim();
  if (!token || token.length > 2048) {
    return { ok: false, error: "Verification failed. Please retry." };
  }

  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);
  if (opts.remoteip) body.set("remoteip", opts.remoteip);

  const doFetch = opts.fetchImpl || fetch;
  try {
    const response = await doFetch(SITEVERIFY, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
      metadata?: { result_with_testing_key?: boolean };
    };
    if (!data?.success) return { ok: false, error: "Verification failed. Please retry." };
    if (data.action && data.action !== opts.action) {
      return { ok: false, error: "Verification failed. Please retry." };
    }
    // Preview only: accept Cloudflare test-key siteverify payloads (hostname example.com).
    if (isPreviewMode(env) && isTestingKeyResult(data)) {
      return { ok: true };
    }
    if (data.hostname && !hostnameAllowed(String(data.hostname), env)) {
      return { ok: false, error: "Verification failed. Please retry." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Verification failed. Please retry." };
  }
}

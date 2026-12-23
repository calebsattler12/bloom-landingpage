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

function hostnameAllowed(hostname: string, env: Env): boolean {
  const expected = expectedHostnames(env);
  if (expected.has(hostname)) return true;
  if (env.ALLOW_VERCEL_PREVIEW_CORS === "true") {
    if (/^bloom-landing.*\.vercel\.app$/i.test(hostname)) return true;
    if (/^.+-calebsattler12s-projects\.vercel\.app$/i.test(hostname)) return true;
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
    if (env.ALLOW_VERCEL_PREVIEW_CORS === "true") return { ok: true };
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
    };
    if (!data?.success) return { ok: false, error: "Verification failed. Please retry." };
    if (data.action && data.action !== opts.action) {
      return { ok: false, error: "Verification failed. Please retry." };
    }
    if (data.hostname && !hostnameAllowed(String(data.hostname), env)) {
      return { ok: false, error: "Verification failed. Please retry." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Verification failed. Please retry." };
  }
}

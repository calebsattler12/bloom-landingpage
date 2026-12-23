/**
 * Shared Turnstile siteverify for Vercel functions.
 * Fail closed in production when TURNSTILE_SECRET is unset.
 * Outside production, skip verification when the secret is unset (local/preview).
 */

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function expectedHostnames() {
  return new Set(["www.runbloom.ai", "runbloom.ai", "localhost"]);
}

/**
 * @param {{ token: string, action: string, remoteip?: string, fetchImpl?: typeof fetch }} options
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function verifyTurnstile({ token, action, remoteip, fetchImpl } = {}) {
  const secret = String(process.env.TURNSTILE_SECRET || "").trim();
  const isProduction = process.env.VERCEL_ENV === "production";

  if (!secret) {
    if (isProduction) {
      return { ok: false, error: "Verification failed. Please retry." };
    }
    return { ok: true };
  }

  const responseToken = String(token || "").trim();
  if (!responseToken || responseToken.length > 2048) {
    return { ok: false, error: "Verification failed. Please retry." };
  }

  const doFetch = fetchImpl || globalThis.fetch;
  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", responseToken);
  if (remoteip) body.set("remoteip", String(remoteip));

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const response = await doFetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const data = await response.json().catch(() => null);
    if (!data || data.success !== true) {
      return { ok: false, error: "Verification failed. Please retry." };
    }
    if (action && data.action && data.action !== action) {
      return { ok: false, error: "Verification failed. Please retry." };
    }
    if (data.hostname && !expectedHostnames().has(String(data.hostname))) {
      return { ok: false, error: "Verification failed. Please retry." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Verification failed. Please retry." };
  }
}

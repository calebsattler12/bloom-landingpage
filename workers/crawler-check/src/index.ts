import { runCrawlerCheck } from "./check";
import { readCache, withinBypassGrace, writeCache } from "./cache";
import { corsHeaders, jsonResponse } from "./cors";
import { SsrfError } from "./ssrf";
import { verifyTurnstile } from "./turnstile";
import type { Env } from "./types";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== "/v1/crawler-check") {
      return jsonResponse(request, env, 404, {
        ok: false,
        code: "NOT_FOUND",
        error: "Not found.",
      });
    }

    let body: {
      domain?: string;
      turnstileToken?: string;
      bypassCache?: boolean;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return jsonResponse(request, env, 400, {
        ok: false,
        code: "INVALID_DOMAIN",
        error: "Enter a domain or URL.",
      });
    }

    // Prefer Cloudflare's edge IP only; never trust client-supplied x-forwarded-for.
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";

    try {
      const ipLimit = await env.IP_RATE_LIMITER.limit({ key: ip });
      if (!ipLimit.success) {
        return jsonResponse(request, env, 429, {
          ok: false,
          code: "RATE_LIMITED",
          limitKind: "ip",
          retryAfterSec: 60,
          error: "Too many checks. Wait a minute and try again.",
        });
      }
    } catch {
      /* ratelimit binding unavailable in some local contexts */
    }

    const turnstile = await verifyTurnstile(env, {
      token: body.turnstileToken || "",
      action: "crawler-check",
      remoteip: ip,
    });
    if (!turnstile.ok) {
      return jsonResponse(request, env, 403, {
        ok: false,
        code: "TURNSTILE_FAILED",
        error: turnstile.error,
      });
    }

    let hostname = "";
    try {
      const { normalizeInputDomain } = await import("./ssrf");
      hostname = normalizeInputDomain(String(body.domain || "")).hostname;
    } catch (error) {
      if (error instanceof SsrfError) {
        return jsonResponse(request, env, 400, {
          ok: false,
          code: error.code,
          error: error.message,
        });
      }
      return jsonResponse(request, env, 400, {
        ok: false,
        code: "INVALID_DOMAIN",
        error: "Enter a domain or URL.",
      });
    }

    const requestOrigin = url.origin;
    let bypass = Boolean(body.bypassCache);
    const cached = await readCache(env, requestOrigin, hostname);

    if (cached && bypass && withinBypassGrace(cached.result.checkedAt)) {
      bypass = false;
    }

    if (bypass) {
      try {
        const bypassLimit = await env.BYPASS_CACHE_LIMITER.limit({ key: ip });
        if (!bypassLimit.success) {
          bypass = false;
        }
      } catch {
        /* ignore */
      }
    }

    if (cached && !bypass) {
      // Domain live-check budget may be exhausted; still return cache.
      return jsonResponse(request, env, 200, {
        ...cached.result,
        cached: true,
        cacheLayer: cached.layer,
        durationMs: 0,
      });
    }

    try {
      const domainLimit = await env.DOMAIN_RATE_LIMITER.limit({ key: hostname });
      if (!domainLimit.success) {
        if (cached) {
          return jsonResponse(request, env, 200, {
            ...cached.result,
            cached: true,
            cacheLayer: cached.layer,
            durationMs: 0,
          });
        }
        return jsonResponse(request, env, 429, {
          ok: false,
          code: "RATE_LIMITED",
          limitKind: "domain",
          retryAfterSec: 60,
          error: "Too many checks. Wait a minute and try again.",
        });
      }
    } catch {
      /* ignore */
    }

    try {
      const result = await runCrawlerCheck(env, String(body.domain || ""));
      await writeCache(env, ctx, requestOrigin, result.domain, result, false);
      return jsonResponse(request, env, 200, result);
    } catch (error) {
      if (error instanceof SsrfError) {
        if (error.code === "TARGET_UNREACHABLE") {
          return jsonResponse(request, env, 502, {
            ok: false,
            code: "TARGET_UNREACHABLE",
            error: error.message,
          });
        }
        return jsonResponse(request, env, 400, {
          ok: false,
          code: error.code,
          error: error.message,
        });
      }
      console.error("crawler-check failed", error);
      return jsonResponse(request, env, 502, {
        ok: false,
        code: "TARGET_UNREACHABLE",
        error: "Could not connect to domain (DNS or TLS error).",
      });
    }
  },
} satisfies ExportedHandler<Env>;

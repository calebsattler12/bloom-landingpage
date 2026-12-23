import type { CheckResult, Env } from "./types";

const POSITIVE_TTL = 3600;
const NEGATIVE_TTL = 120;

export function cacheKeyUrl(origin: string, hostname: string): string {
  return `${origin.replace(/\/$/, "")}/cache/v1/check/${hostname}`;
}

export function kvKey(hostname: string): string {
  return `v1:check:${hostname}`;
}

export async function readCache(
  env: Env,
  requestOrigin: string,
  hostname: string
): Promise<{ result: CheckResult; layer: "cache_api" | "kv" } | null> {
  const keyUrl = cacheKeyUrl(requestOrigin, hostname);
  try {
    const cache = caches.default;
    const hit = await cache.match(new Request(keyUrl, { method: "GET" }));
    if (hit) {
      const json = (await hit.json()) as CheckResult;
      return { result: json, layer: "cache_api" };
    }
  } catch {
    /* Cache API may be a no-op on workers.dev */
  }

  try {
    const fromKv = await env.CRAWLER_CACHE.get(kvKey(hostname), {
      type: "json",
      cacheTtl: 60,
    });
    if (fromKv && typeof fromKv === "object") {
      const result = fromKv as CheckResult;
      // Best-effort warm Cache API
      writeCacheApi(requestOrigin, hostname, result).catch(() => undefined);
      return { result, layer: "kv" };
    }
  } catch {
    /* ignore */
  }
  return null;
}

async function writeCacheApi(origin: string, hostname: string, result: CheckResult) {
  const cache = caches.default;
  const keyUrl = cacheKeyUrl(origin, hostname);
  await cache.put(
    new Request(keyUrl, { method: "GET" }),
    new Response(JSON.stringify(result), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, s-maxage=3600",
      },
    })
  );
}

export async function writeCache(
  env: Env,
  ctx: ExecutionContext,
  requestOrigin: string,
  hostname: string,
  result: CheckResult,
  negative = false
) {
  const ttl = negative ? NEGATIVE_TTL : POSITIVE_TTL;
  ctx.waitUntil(
    (async () => {
      try {
        await env.CRAWLER_CACHE.put(kvKey(hostname), JSON.stringify(result), {
          expirationTtl: ttl,
        });
      } catch {
        /* ignore */
      }
      try {
        await writeCacheApi(requestOrigin, hostname, result);
      } catch {
        /* ignore */
      }
    })()
  );
}

export function withinBypassGrace(checkedAt: string, now = Date.now()): boolean {
  const t = Date.parse(checkedAt);
  if (!Number.isFinite(t)) return false;
  return now - t < 120_000;
}

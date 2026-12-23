import { assertSafeUrl, resolveAndAssertPublic, SsrfError } from "./ssrf";

export async function readCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.slice(0, Math.max(0, maxBytes - (total - value.byteLength))));
        await response.body.cancel().catch(() => undefined);
        break;
      }
      chunks.push(value);
    }
  } catch {
    await response.body?.cancel().catch(() => undefined);
  }
  const merged = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}

export interface SafeFetchResult {
  response: Response;
  finalUrl: string;
  body: string;
}

export async function safeFetch(
  startUrl: string,
  init: RequestInit & { maxBytes?: number; timeoutMs?: number } = {},
  fetchImpl: typeof fetch = fetch
): Promise<SafeFetchResult> {
  const maxBytes = init.maxBytes ?? 256_000;
  const timeoutMs = init.timeoutMs ?? 5000;
  let current = assertSafeUrl(startUrl);
  await resolveAndAssertPublic(current.hostname, fetchImpl);

  for (let hop = 0; hop <= 3; hop++) {
    const response = await fetchImpl(current.toString(), {
      method: init.method || "GET",
      headers: init.headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location) {
        throw new SsrfError("TARGET_UNREACHABLE", "Redirect missing Location header.");
      }
      if (hop === 3) {
        throw new SsrfError("TARGET_UNREACHABLE", "Too many redirects.");
      }
      const next = new URL(location, current);
      current = assertSafeUrl(next.toString());
      await resolveAndAssertPublic(current.hostname, fetchImpl);
      continue;
    }

    const body = await readCapped(response, maxBytes);
    return { response, finalUrl: current.toString(), body };
  }

  throw new SsrfError("TARGET_UNREACHABLE", "Too many redirects.");
}

export async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  }
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => run());
  await Promise.all(runners);
  return results;
}

import type { LiveVerdict } from "./types";

export interface ProbeClassification {
  verdict: LiveVerdict;
  wafSignature?: string;
  crawlerPrice?: string;
  detail?: string;
}

export function classifyProbe(opts: {
  status: number;
  headers: Headers;
  body: string;
  /** Actual response body length; use when body text was truncated for inspection. */
  bodyBytes?: number;
  baselineStatus?: number;
  baselineBytes?: number;
}): ProbeClassification {
  const server = (opts.headers.get("server") || "").toLowerCase();
  const cfMitigated = (opts.headers.get("cf-mitigated") || "").toLowerCase();
  const crawlerPrice = opts.headers.get("crawler-price") || undefined;
  const body = opts.body || "";
  const bodyBytes = opts.bodyBytes ?? body.length;
  const lower = body.toLowerCase();

  if (
    opts.status === 402 ||
    crawlerPrice ||
    (server.includes("cloudflare") &&
      (lower.includes("payment") || lower.includes("pay per crawl") || lower.includes("licensing")))
  ) {
    return {
      verdict: "pay_per_crawl",
      wafSignature: "cloudflare_pay_per_crawl",
      crawlerPrice,
      detail: "Site or Cloudflare AI Crawl Control returned a payment-required response for this crawler.",
    };
  }

  if (cfMitigated.includes("challenge")) {
    return {
      verdict: "challenged",
      wafSignature: "cloudflare",
      detail: "Cloudflare challenge detected (cf-mitigated).",
    };
  }

  if (
    server.includes("cloudflare") &&
    [403, 429, 503].includes(opts.status) &&
    (/\/cdn-cgi\/challenge-platform\//i.test(body) ||
      body.includes("cf_chl_opt") ||
      body.includes("Just a moment...") ||
      body.includes("Attention Required! | Cloudflare"))
  ) {
    return {
      verdict: "challenged",
      wafSignature: "cloudflare",
      detail: "Cloudflare challenge or block page detected.",
    };
  }

  if (
    opts.headers.get("x-vercel-mitigated") ||
    body.includes("Vercel Security Checkpoint")
  ) {
    return { verdict: "blocked_waf", wafSignature: "vercel" };
  }
  if (opts.headers.get("x-amzn-waf-action") || body.includes("aws-waf-captcha")) {
    return { verdict: "blocked_waf", wafSignature: "aws_waf" };
  }
  if (
    opts.headers.get("x-datadome") ||
    body.includes("captcha-delivery.com") ||
    body.includes("_Incapsula_Resource") ||
    (body.includes("Access Denied") && body.includes("Reference #"))
  ) {
    return { verdict: "blocked_waf", wafSignature: "bot_protection" };
  }

  if (opts.status === 429) {
    return { verdict: "rate_limited" };
  }
  if ([401, 403, 406, 451, 503].includes(opts.status)) {
    return { verdict: "blocked_waf", detail: `HTTP ${opts.status}` };
  }

  // Soft block / cloaking vs baseline Chrome fetch (compare real byte length, not discarded text).
  const titleMatch = body.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = (titleMatch?.[1] || "").trim();
  if (
    opts.baselineStatus === 200 &&
    (opts.baselineBytes || 0) > 5000 &&
    opts.status === 200 &&
    (bodyBytes < 1000 ||
      /^(Access Denied|Just a moment|Robot Check)/i.test(title))
  ) {
    return {
      verdict: "blocked_waf",
      wafSignature: "soft_block",
      detail: "Bot User-Agent received a much smaller or challenge-like page than the baseline browser fetch.",
    };
  }

  if (opts.status >= 200 && opts.status < 300) {
    return { verdict: "allowed" };
  }

  return { verdict: "error_timeout", detail: `HTTP ${opts.status}` };
}

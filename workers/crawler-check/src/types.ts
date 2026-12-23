export type CrawlerCategory = "search" | "user" | "training";

export type LiveVerdict =
  | "allowed"
  | "blocked_waf"
  | "challenged"
  | "rate_limited"
  | "pay_per_crawl"
  | "error_timeout";

export type OverallStatus = "pass" | "partial" | "blocked";

export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  CRAWLER_CACHE: KVNamespace;
  IP_RATE_LIMITER: RateLimitBinding;
  DOMAIN_RATE_LIMITER: RateLimitBinding;
  BYPASS_CACHE_LIMITER: RateLimitBinding;
  TURNSTILE_SECRET?: string;
  ALLOW_VERCEL_PREVIEW_CORS?: string;
}

export interface CrawlerDef {
  name: string;
  category: CrawlerCategory;
  robotsToken: string;
  liveProbe: boolean;
  userAgent?: string;
  robotsNote?: string;
}

export interface LiveProbeResult {
  tested: boolean;
  verdict?: LiveVerdict;
  status?: number;
  wafSignature?: string;
  crawlerPrice?: string;
  detail?: string;
}

export interface CrawlerRow {
  name: string;
  category: CrawlerCategory;
  robotsAllowed: boolean | null;
  robotsMatchedGroup: string | null;
  liveProbe: LiveProbeResult;
}

export interface FixItem {
  id: string;
  title: string;
  summary: string;
  body?: string;
}

export interface CheckResult {
  ok: true;
  domain: string;
  canonicalUrl: string;
  checkedAt: string;
  cached: boolean;
  cacheLayer: "cache_api" | "kv" | "miss";
  durationMs: number;
  summary: {
    overallStatus: OverallStatus;
    headline: string;
    detail: string;
    wafDetected?: string;
  };
  robotsTxt: {
    found: boolean;
    status?: number;
    isHtmlSoft404?: boolean;
    crawlDelay?: number | null;
    sitemapDeclared?: boolean;
    detail?: string;
  };
  crawlers: CrawlerRow[];
  sitemap: {
    found: boolean;
    urlsChecked: string[];
    declaredInRobots: boolean;
  };
  llmsTxt: {
    found: boolean;
    isHtmlSoft404?: boolean;
    title?: string;
    linkCount?: number;
  };
  indexability: {
    hasNoindex: boolean;
    xRobotsTag?: string[];
    metaRobots?: string[];
    canonical?: string;
    title?: string;
    description?: string;
    contentSignal?: string[];
  };
  schema: {
    types: string[];
    parseErrors: number;
  };
  fixes: FixItem[];
  emailSummary: string;
  noHttps?: boolean;
}

export interface ApiError {
  ok: false;
  code: string;
  error: string;
  limitKind?: "ip" | "domain" | "bypass";
  retryAfterSec?: number;
}

import { BASELINE_UA, CRAWLERS, PRIMARY_SEARCH_BOTS } from "./crawlers";
import { buildFixes } from "./fixes";
import { extractIndexability, extractLlmsMeta, extractSchema } from "./html";
import { looksLikeHtml, isPathAllowed, parseRobotsTxt } from "./robots";
import { classifyProbe } from "./probes";
import { mapPool, safeFetch } from "./fetch-safe";
import { normalizeInputDomain, SsrfError } from "./ssrf";
import type { CheckResult, CrawlerRow, Env, OverallStatus } from "./types";

function headlineFor(status: OverallStatus): string {
  if (status === "pass") return "AI Search Engines Can Read Your Site";
  if (status === "blocked") return "AI Search Engines Are Blocked";
  return "Partially Readable";
}

function computeStatus(rows: CrawlerRow[], hasNoindex: boolean): OverallStatus {
  if (hasNoindex) return "blocked";
  const primary = rows.filter((r) =>
    PRIMARY_SEARCH_BOTS.includes(r.name as (typeof PRIMARY_SEARCH_BOTS)[number])
  );
  const blocked = primary.filter((r) => {
    if (r.robotsAllowed === false) return true;
    if (!r.liveProbe.tested) return false;
    return r.liveProbe.verdict && r.liveProbe.verdict !== "allowed";
  });
  if (blocked.length >= 1 && blocked.length === primary.length) return "blocked";
  if (blocked.length >= 1) return "blocked";
  const softIssues = rows.some(
    (r) =>
      r.liveProbe.verdict === "pay_per_crawl" ||
      r.liveProbe.verdict === "challenged" ||
      r.liveProbe.verdict === "blocked_waf"
  );
  if (softIssues) return "blocked";
  return "pass";
}

function refineStatus(
  status: OverallStatus,
  opts: { sitemap: boolean; llms: boolean; schemaTypes: string[] }
): OverallStatus {
  if (status === "blocked") return status;
  if (!opts.sitemap || !opts.llms || opts.schemaTypes.length === 0) return "partial";
  return status;
}

export async function runCrawlerCheck(
  env: Env,
  domainInput: string,
  fetchImpl: typeof fetch = fetch
): Promise<CheckResult> {
  const started = Date.now();
  const { hostname } = normalizeInputDomain(domainInput);
  let noHttps = false;
  let canonicalHost = hostname;
  let canonicalUrl = `https://${hostname}/`;

  // Wave 1
  let homeHtml = "";
  let homeHeaders = new Headers();
  let homeStatus = 0;
  let homeBytes = 0;

  try {
    const home = await safeFetch(
      `https://${hostname}/`,
      {
        headers: {
          "User-Agent": BASELINE_UA,
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "gzip, br",
          "Cache-Control": "no-cache",
        },
        maxBytes: 256_000,
        timeoutMs: 5000,
      },
      fetchImpl
    );
    homeHtml = home.body;
    homeHeaders = home.response.headers;
    homeStatus = home.response.status;
    homeBytes = home.body.length;
    canonicalUrl = home.finalUrl.endsWith("/") ? home.finalUrl : `${new URL(home.finalUrl).origin}/`;
    canonicalHost = new URL(canonicalUrl).hostname;
  } catch (error) {
    if (error instanceof SsrfError) throw error;
    // Fall back to http once
    try {
      const home = await safeFetch(
        `http://${hostname}/`,
        {
          headers: { "User-Agent": BASELINE_UA, Accept: "text/html,application/xhtml+xml" },
          maxBytes: 256_000,
          timeoutMs: 5000,
        },
        fetchImpl
      );
      noHttps = true;
      homeHtml = home.body;
      homeHeaders = home.response.headers;
      homeStatus = home.response.status;
      homeBytes = home.body.length;
      canonicalUrl = home.finalUrl;
      canonicalHost = new URL(canonicalUrl).hostname;
    } catch (err2) {
      if (err2 instanceof SsrfError) throw err2;
      throw new SsrfError("TARGET_UNREACHABLE", "Could not connect to domain (DNS or TLS error).");
    }
  }

  const scheme = new URL(canonicalUrl).protocol.replace(":", "");

  const [robotsRes, llmsRes] = await Promise.allSettled([
    safeFetch(
      `${scheme}://${canonicalHost}/robots.txt`,
      {
        headers: { "User-Agent": BASELINE_UA, Accept: "text/plain,*/*" },
        maxBytes: 512_000,
        timeoutMs: 5000,
      },
      fetchImpl
    ),
    safeFetch(
      `${scheme}://${canonicalHost}/llms.txt`,
      {
        headers: { "User-Agent": BASELINE_UA, Accept: "text/plain,*/*" },
        maxBytes: 64_000,
        timeoutMs: 5000,
      },
      fetchImpl
    ),
  ]);

  let robotsFound = false;
  let robotsHtmlSoft404 = false;
  let robotsStatus: number | undefined;
  let robotsDetail = "";
  let parsedRobots = parseRobotsTxt("");
  let sitemapDeclared = false;
  const sitemapUrls: string[] = [];

  if (robotsRes.status === "fulfilled") {
    robotsStatus = robotsRes.value.response.status;
    const ct = robotsRes.value.response.headers.get("content-type");
    if (robotsStatus === 200) {
      if (looksLikeHtml(ct, robotsRes.value.body)) {
        robotsHtmlSoft404 = true;
        robotsFound = false;
        robotsDetail = "CMS or SPA catch-all is serving HTML at /robots.txt.";
      } else {
        robotsFound = true;
        parsedRobots = parseRobotsTxt(robotsRes.value.body);
        sitemapDeclared = parsedRobots.sitemaps.length > 0;
        sitemapUrls.push(...parsedRobots.sitemaps.slice(0, 2));
      }
    } else if (robotsStatus === 404 || robotsStatus === 410) {
      robotsFound = false;
      robotsDetail = "No robots.txt found (crawlers are implicitly allowed by policy).";
    } else if (robotsStatus === 402) {
      robotsDetail = "robots.txt returned 402 pay-per-crawl.";
    } else if ([403, 429].includes(robotsStatus) || robotsStatus >= 500) {
      robotsDetail = "robots.txt blocked or errored; crawlers often pause when robots.txt is unreachable.";
    }
  } else {
    robotsDetail = "Could not fetch robots.txt.";
  }

  if (!sitemapUrls.length) {
    sitemapUrls.push(
      `${scheme}://${canonicalHost}/sitemap.xml`,
      `${scheme}://${canonicalHost}/sitemap_index.xml`
    );
  }

  let llmsFound = false;
  let llmsHtmlSoft404 = false;
  let llmsTitle: string | undefined;
  let llmsLinks = 0;
  if (llmsRes.status === "fulfilled" && llmsRes.value.response.status === 200) {
    const ct = llmsRes.value.response.headers.get("content-type");
    if (looksLikeHtml(ct, llmsRes.value.body)) {
      llmsHtmlSoft404 = true;
    } else {
      llmsFound = true;
      const meta = extractLlmsMeta(llmsRes.value.body);
      llmsTitle = meta.title;
      llmsLinks = meta.linkCount;
    }
  }

  // Sitemap checks (up to 2)
  let sitemapFound = false;
  const checkedSitemaps: string[] = [];
  for (const sm of sitemapUrls.slice(0, 2)) {
    checkedSitemaps.push(sm);
    try {
      const res = await safeFetch(
        sm,
        {
          headers: { "User-Agent": BASELINE_UA, Accept: "application/xml,text/xml,*/*" },
          maxBytes: 64_000,
          timeoutMs: 5000,
        },
        fetchImpl
      );
      const ct = res.response.headers.get("content-type");
      if (
        res.response.status === 200 &&
        !looksLikeHtml(ct, res.body) &&
        /<(urlset|sitemapindex)[\s>]/i.test(res.body)
      ) {
        sitemapFound = true;
        break;
      }
    } catch {
      /* continue */
    }
  }

  const indexability = extractIndexability(homeHtml, homeHeaders);
  const schema = extractSchema(homeHtml);

  // Evaluate robots for each crawler
  const rows: CrawlerRow[] = CRAWLERS.map((bot) => {
    const decision = isPathAllowed(parsedRobots, bot.robotsToken, "/");
    return {
      name: bot.name,
      category: bot.category,
      robotsAllowed: robotsFound || (!robotsHtmlSoft404 && robotsStatus !== 403)
        ? robotsFound
          ? decision.allowed
          : true
        : robotsHtmlSoft404
          ? null
          : decision.allowed,
      robotsMatchedGroup: decision.matchedGroup,
      liveProbe: { tested: false },
    };
  });

  // Fix robotsAllowed when no robots found (implicit allow)
  if (!robotsFound && !robotsHtmlSoft404) {
    for (const row of rows) {
      row.robotsAllowed = true;
      row.robotsMatchedGroup = null;
    }
  }

  // Live probes in waves of 6
  const probeBots = CRAWLERS.filter((c) => c.liveProbe && c.userAgent);
  await mapPool(probeBots, 6, async (bot) => {
    const row = rows.find((r) => r.name === bot.name);
    if (!row) return;
    try {
      const res = await safeFetch(
        `${scheme}://${canonicalHost}/`,
        {
          headers: {
            "User-Agent": bot.userAgent!,
            Accept: "text/html,application/xhtml+xml",
            "Accept-Encoding": "gzip, br",
            "Cache-Control": "no-cache",
          },
          maxBytes: 32_000,
          timeoutMs: 4500,
        },
        fetchImpl
      );
      const needBody =
        res.response.status < 200 ||
        res.response.status >= 300 ||
        res.response.status === 402 ||
        res.body.length < 2000;
      const body = needBody ? res.body : "";
      const classified = classifyProbe({
        status: res.response.status,
        headers: res.response.headers,
        body,
        baselineStatus: homeStatus,
        baselineBytes: homeBytes,
      });
      row.liveProbe = {
        tested: true,
        verdict: classified.verdict,
        status: res.response.status,
        wafSignature: classified.wafSignature,
        crawlerPrice: classified.crawlerPrice,
        detail: classified.detail,
      };
    } catch {
      row.liveProbe = { tested: true, verdict: "error_timeout" };
    }
  });

  let overall = computeStatus(rows, indexability.hasNoindex);
  overall = refineStatus(overall, {
    sitemap: sitemapFound,
    llms: llmsFound,
    schemaTypes: schema.types,
  });

  // If most search bots pass but only training restricted and missing llms, keep partial/pass logic
  const searchOk = PRIMARY_SEARCH_BOTS.every((name) => {
    const row = rows.find((r) => r.name === name);
    if (!row) return false;
    if (row.robotsAllowed === false) return false;
    if (row.liveProbe.tested && row.liveProbe.verdict && row.liveProbe.verdict !== "allowed")
      return false;
    return true;
  });
  if (!searchOk) overall = "blocked";
  else if (overall === "blocked" && !indexability.hasNoindex) {
    // recompute: if search ok, not blocked by search
    overall = refineStatus("pass", {
      sitemap: sitemapFound,
      llms: llmsFound,
      schemaTypes: schema.types,
    });
  }

  const fixes = buildFixes({
    robotsHtmlSoft404,
    crawlers: rows,
    sitemapFound,
    sitemapDeclared,
    llmsFound,
    indexability,
    schema,
  });

  const wafDetected =
    rows.find((r) => r.liveProbe.wafSignature)?.liveProbe.wafSignature || undefined;

  const detailParts = [
    searchOk
      ? "Primary AI search crawlers look allowed."
      : "One or more primary AI search crawlers are blocked.",
    sitemapFound ? "Sitemap found." : "Sitemap missing or invalid.",
    llmsFound ? "llms.txt found." : "llms.txt missing.",
    indexability.hasNoindex ? "Homepage has noindex." : "Homepage looks indexable.",
  ];
  if (noHttps) detailParts.push("No HTTPS (fell back to http).");

  const emailSummary = [
    `Crawler pre-check for ${canonicalHost}: ${headlineFor(overall)}.`,
    detailParts.join(" "),
    fixes[0] ? `Top fix: ${fixes[0].title}.` : "No urgent crawler fixes detected.",
  ]
    .join(" ")
    .slice(0, 1200);

  const crawlDelay =
    parsedRobots.groups.map((g) => g.crawlDelay).find((d) => d != null) ?? null;

  return {
    ok: true,
    domain: canonicalHost,
    canonicalUrl,
    checkedAt: new Date().toISOString(),
    cached: false,
    cacheLayer: "miss",
    durationMs: Date.now() - started,
    summary: {
      overallStatus: overall,
      headline: headlineFor(overall),
      detail: detailParts.join(" "),
      wafDetected,
    },
    robotsTxt: {
      found: robotsFound,
      status: robotsStatus,
      isHtmlSoft404: robotsHtmlSoft404 || undefined,
      crawlDelay,
      sitemapDeclared,
      detail: robotsDetail || undefined,
    },
    crawlers: rows,
    sitemap: {
      found: sitemapFound,
      urlsChecked: checkedSitemaps,
      declaredInRobots: sitemapDeclared,
    },
    llmsTxt: {
      found: llmsFound,
      isHtmlSoft404: llmsHtmlSoft404 || undefined,
      title: llmsTitle,
      linkCount: llmsFound ? llmsLinks : undefined,
    },
    indexability: {
      hasNoindex: indexability.hasNoindex,
      xRobotsTag: indexability.xRobotsTag,
      metaRobots: indexability.metaRobots,
      canonical: indexability.canonical,
      title: indexability.title,
      description: indexability.description,
      contentSignal: indexability.contentSignal,
    },
    schema,
    fixes,
    emailSummary,
    noHttps: noHttps || undefined,
  };
}

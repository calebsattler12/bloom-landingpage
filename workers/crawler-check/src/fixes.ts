import type { CheckResult, CrawlerRow, FixItem } from "./types";
import { PRIMARY_SEARCH_BOTS } from "./crawlers";

export function buildFixes(input: {
  robotsHtmlSoft404?: boolean;
  crawlers: CrawlerRow[];
  sitemapFound: boolean;
  sitemapDeclared: boolean;
  llmsFound: boolean;
  indexability: CheckResult["indexability"];
  schema: CheckResult["schema"];
}): FixItem[] {
  const fixes: FixItem[] = [];
  const searchBlocked = input.crawlers.filter(
    (c) =>
      PRIMARY_SEARCH_BOTS.includes(c.name as (typeof PRIMARY_SEARCH_BOTS)[number]) &&
      (c.robotsAllowed === false ||
        (c.liveProbe.tested &&
          c.liveProbe.verdict &&
          c.liveProbe.verdict !== "allowed"))
  );

  if (input.robotsHtmlSoft404 || searchBlocked.some((c) => c.robotsAllowed === false)) {
    fixes.push({
      id: "robots_txt",
      title: "Allow AI search crawlers in robots.txt",
      summary:
        "Publish a real robots.txt that allows primary AI search crawlers while optionally disallowing training crawlers.",
      body: `User-agent: OAI-SearchBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Googlebot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: bingbot
Allow: /

User-agent: Applebot
Allow: /

User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: meta-externalagent
Disallow: /

User-agent: *
Allow: /

Sitemap: https://www.example.com/sitemap.xml`,
    });
  }

  const cf = input.crawlers.find(
    (c) =>
      c.liveProbe.wafSignature === "cloudflare" ||
      c.liveProbe.verdict === "challenged"
  );
  if (cf) {
    fixes.push({
      id: "cloudflare_waf",
      title: "Open Cloudflare Bot Fight Mode / WAF for AI crawlers",
      summary:
        "Free-plan Bot Fight Mode cannot be bypassed with WAF Skip rules. Disable BFM or upgrade to Pro and create a Skip rule for official crawler IPs and User-Agents above blocking rules.",
      body: `1. In Cloudflare, review Bot Fight Mode vs Super Bot Fight Mode.
2. Prefer Skip rules matched to official crawler IP lists and User-Agent tokens.
3. Place Skip rules above blocking / challenge rules.
4. Retest with this checker after saving.`,
    });
  }

  const needsGenericWafFix =
    !fixes.some((f) => f.id === "cloudflare_waf") &&
    input.crawlers.some(
      (c) =>
        c.liveProbe.verdict === "blocked_waf" ||
        c.liveProbe.verdict === "rate_limited"
    );
  if (needsGenericWafFix) {
    fixes.push({
      id: "waf_bot_protection",
      title: "Allow AI crawlers through your WAF or bot protection",
      summary:
        "Live probes were blocked or challenged by bot protection. Create allow/skip rules for official AI crawler User-Agents and published IP ranges, then retest. If your WAF only allows official IPs, this checker can show blocked while real crawlers still pass.",
      body: `1. Identify the WAF or bot product returning the block (Cloudflare, Vercel, AWS WAF, DataDome, Imperva, or similar).
2. Add a Skip or Allow rule for the AI search crawler User-Agents and their official IP lists.
3. Place that rule above challenge and block rules.
4. Retest with this checker and confirm from official crawler IP docs when results disagree.`,
    });
  }

  const pay = input.crawlers.find((c) => c.liveProbe.verdict === "pay_per_crawl");
  if (pay) {
    fixes.push({
      id: "pay_per_crawl",
      title: "Review Cloudflare Pay Per Crawl / AI Crawl Control",
      summary:
        "A 402 or crawler-price response means unpaid AI crawlers may be refused. If you want search crawlers to pass without payment, adjust AI Crawl Control settings.",
    });
  }

  if (input.indexability.hasNoindex) {
    fixes.push({
      id: "noindex",
      title: "Remove homepage noindex",
      summary:
        "Your homepage sends a noindex signal via X-Robots-Tag or a meta robots tag. Remove it on production so search and AI citation systems can index the page.",
    });
  }

  if (!input.sitemapFound) {
    fixes.push({
      id: "sitemap",
      title: "Add a valid XML sitemap",
      summary: input.sitemapDeclared
        ? "robots.txt declares a Sitemap line, but the sitemap URL did not return valid XML. Fix the target file."
        : "Add a Sitemap: line to robots.txt pointing at a valid XML sitemap or sitemap index.",
    });
  }

  if (!input.schema.types.includes("Organization") || !input.schema.types.includes("WebSite")) {
    fixes.push({
      id: "schema",
      title: "Add Organization and WebSite JSON-LD",
      summary:
        "Homepage JSON-LD is missing Organization and/or WebSite types. Add valid JSON-LD so crawlers can understand the entity behind the site.",
    });
  }

  if (input.schema.parseErrors > 0) {
    fixes.push({
      id: "schema_parse",
      title: "Fix invalid JSON-LD",
      summary: `Found ${input.schema.parseErrors} JSON-LD block(s) that failed to parse. Validate the script contents as JSON.`,
    });
  }

  return fixes;
}

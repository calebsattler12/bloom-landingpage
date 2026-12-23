import { describe, expect, it } from "vitest";
import { classifyProbe } from "../src/probes";
import { buildFixes } from "../src/fixes";
import type { CrawlerRow } from "../src/types";

describe("soft-block uses bodyBytes, not discarded text length", () => {
  it("does not mark a normal 10KB bot response as soft_block when bodyBytes is passed", () => {
    const large = "x".repeat(10_700);
    const result = classifyProbe({
      status: 200,
      headers: new Headers({ "content-type": "text/html" }),
      body: "", // discarded text would previously false-positive soft_block
      bodyBytes: large.length,
      baselineStatus: 200,
      baselineBytes: 12_000,
    });
    expect(result.verdict).toBe("allowed");
    expect(result.wafSignature).toBeUndefined();
  });

  it("still flags a truly tiny bot response vs a large baseline", () => {
    const result = classifyProbe({
      status: 200,
      headers: new Headers(),
      body: "<html>blocked</html>",
      bodyBytes: 20,
      baselineStatus: 200,
      baselineBytes: 12_000,
    });
    expect(result.verdict).toBe("blocked_waf");
    expect(result.wafSignature).toBe("soft_block");
  });
});

describe("WAF fixes when probes are blocked", () => {
  it("adds a plain-English WAF fix when live probes are blocked_waf", () => {
    const crawlers: CrawlerRow[] = [
      {
        name: "OAI-SearchBot",
        category: "search",
        robotsAllowed: true,
        robotsMatchedGroup: "*",
        liveProbe: {
          tested: true,
          verdict: "blocked_waf",
          wafSignature: "soft_block",
        },
      },
    ];
    const fixes = buildFixes({
      crawlers,
      sitemapFound: true,
      sitemapDeclared: true,
      llmsFound: true,
      indexability: {
        hasNoindex: false,
        xRobotsTag: [],
        metaRobots: [],
        contentSignal: [],
      },
      schema: { types: ["Organization", "WebSite"], parseErrors: 0 },
    });
    expect(fixes.some((f) => f.id === "waf_bot_protection" || f.id === "cloudflare_waf")).toBe(
      true
    );
    expect(fixes[0]?.title?.length).toBeGreaterThan(0);
  });
});

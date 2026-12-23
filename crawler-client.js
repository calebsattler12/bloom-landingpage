/**
 * Shared helpers for Bloom crawler-check API calls and analytics.
 */
(function (global) {
  function toolsConfig() {
    return global.BLOOM_TOOLS || {};
  }

  function apiBase() {
    return String(toolsConfig().apiBase || "").replace(/\/$/, "");
  }

  function track(eventName, detail) {
    try {
      global.dataLayer = global.dataLayer || [];
      global.dataLayer.push(Object.assign({ event: eventName }, detail || {}));
      if (typeof global.gtag === "function") {
        global.gtag("event", eventName, detail || {});
      }
    } catch (error) {
      console.warn("Analytics event failed", error);
    }
  }

  function hostnameFromInput(value) {
    var trimmed = String(value || "").trim();
    if (!trimmed) return "";
    if (!/^https?:\/\//i.test(trimmed)) trimmed = "https://" + trimmed;
    try {
      return new URL(trimmed).hostname.toLowerCase();
    } catch {
      return "";
    }
  }

  /**
   * @param {{ domain: string, turnstileToken?: string, bypassCache?: boolean, signal?: AbortSignal }} options
   */
  async function runCrawlerCheck(options) {
    var base = apiBase();
    if (!base) {
      throw new Error("Crawler API is not configured.");
    }
    var response = await fetch(base + "/v1/crawler-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: options.domain,
        turnstileToken: options.turnstileToken || "",
        bypassCache: Boolean(options.bypassCache),
      }),
      signal: options.signal,
    });
    var data = await response.json().catch(function () {
      return {};
    });
    if (!response.ok || !data.ok) {
      var err = new Error(data.error || "Crawler check failed.");
      err.code = data.code || "CHECK_FAILED";
      err.status = response.status;
      err.payload = data;
      throw err;
    }
    return data;
  }

  function primarySearchBots(result) {
    var names = [
      "OAI-SearchBot",
      "PerplexityBot",
      "Googlebot",
      "Claude-SearchBot",
      "bingbot",
      "Applebot",
    ];
    var list = (result && result.crawlers) || [];
    return names.map(function (name) {
      var row = list.find(function (item) {
        return item && item.name === name;
      });
      return {
        name: name,
        status: row
          ? row.robotsAllowed === false
            ? "blocked"
            : row.liveProbe && row.liveProbe.verdict && row.liveProbe.verdict !== "allowed"
              ? "blocked"
              : "allowed"
          : "unknown",
        raw: row || null,
      };
    });
  }

  function renderPrecheckCard(container, state) {
    if (!container) return;
    if (state.phase === "loading") {
      container.hidden = false;
      container.innerHTML =
        '<p class="precheck-kicker">While you wait: Instant AI crawler pre-check</p>' +
        '<div class="precheck-skeleton" aria-hidden="true"><span></span><span></span><span></span></div>' +
        "<p class=\"precheck-note\">Checking robots.txt, live crawler access, sitemap, and llms.txt…</p>";
      return;
    }
    if (state.phase === "skipped") {
      container.hidden = false;
      container.innerHTML =
        '<p class="precheck-kicker">While you wait</p>' +
        "<p class=\"precheck-note\">Your snapshot email is on the way. The live site pre-check was skipped because the site took too long to respond.</p>";
      return;
    }
    if (state.phase !== "ready" || !state.result) {
      container.hidden = true;
      container.innerHTML = "";
      return;
    }

    var result = state.result;
    var summary = (result.summary && result.summary.headline) || "Crawler check complete";
    var status = (result.summary && result.summary.overallStatus) || "partial";
    var bots = primarySearchBots(result);
    var botHtml = bots
      .map(function (bot) {
        var cls = bot.status === "allowed" ? "ok" : bot.status === "blocked" ? "bad" : "warn";
        return (
          '<li class="precheck-bot ' +
          cls +
          '"><span class="dot" aria-hidden="true"></span>' +
          bot.name +
          "</li>"
        );
      })
      .join("");

    var signals = [];
    if (result.sitemap) {
      signals.push(result.sitemap.found ? "Sitemap found" : "Sitemap missing");
    }
    if (result.llmsTxt) {
      signals.push(result.llmsTxt.found ? "llms.txt found" : "llms.txt missing");
    }
    if (result.schema) {
      signals.push(
        result.schema.types && result.schema.types.length
          ? "Schema types: " + result.schema.types.slice(0, 4).join(", ")
          : "No JSON-LD schema detected"
      );
    }

    var fixes = ((result.fixes || []).slice(0, 2) || [])
      .map(function (fix) {
        return "<li>" + escapeHtml(fix.title || fix.id || "Fix") + "</li>";
      })
      .join("");

    var domain = result.domain || "";
    container.hidden = false;
    container.innerHTML =
      '<p class="precheck-kicker">While you wait: Instant AI crawler pre-check</p>' +
      '<p class="precheck-status status-' +
      escapeHtml(status) +
      '">' +
      escapeHtml(summary) +
      "</p>" +
      '<ul class="precheck-bots" aria-label="Primary AI search crawlers">' +
      botHtml +
      "</ul>" +
      (signals.length
        ? '<p class="precheck-signals">' + escapeHtml(signals.join(" · ")) + "</p>"
        : "") +
      (fixes
        ? '<div class="precheck-fixes"><p class="precheck-fixes-label">Top fixes</p><ul>' +
          fixes +
          "</ul></div>"
        : "") +
      '<p class="precheck-caveat">Live probes test User-Agent responses from our edge. If your WAF allows official crawler IPs only, a probe can show blocked while real crawlers pass.</p>' +
      '<div class="section-cta precheck-cta">' +
      '<a class="btn btn-secondary btn-sm" data-book-call-click data-entry-source="snapshot_precheck" data-overall-status="' +
      escapeHtml(status) +
      '" href="https://calendar.app.google/zw5FN51UGRgyidLv7" target="_blank" rel="noopener">Book a call</a>' +
      '<a class="text-link" href="/tools/ai-crawler-checker/?domain=' +
      encodeURIComponent(domain) +
      '">Open full crawler report</a>' +
      "</div>";
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  global.BloomCrawler = {
    toolsConfig: toolsConfig,
    apiBase: apiBase,
    track: track,
    hostnameFromInput: hostnameFromInput,
    runCrawlerCheck: runCrawlerCheck,
    primarySearchBots: primarySearchBots,
    renderPrecheckCard: renderPrecheckCard,
    escapeHtml: escapeHtml,
  };
})(window);

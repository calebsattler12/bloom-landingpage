/**
 * Standalone AI crawler-access checker page logic.
 */
(function () {
  var form = document.querySelector("[data-crawler-form]");
  if (!form || !window.BloomCrawler) return;

  var errorEl = form.querySelector("[data-crawler-error]");
  var results = document.querySelector("[data-crawler-results]");
  var submit = form.querySelector('button[type="submit"]');
  var turnstileMount = form.querySelector("[data-turnstile]");
  var widgetId = null;
  var cfg = window.BloomCrawler.toolsConfig();

  function track() {
    return window.BloomCrawler.track.apply(null, arguments);
  }

  function ensureTurnstile() {
    if (!turnstileMount || !cfg.turnstileSiteKey) return Promise.resolve(null);
    if (widgetId != null) return Promise.resolve(widgetId);
    return new Promise(function (resolve) {
      function render() {
        if (!window.turnstile) {
          resolve(null);
          return;
        }
        widgetId = window.turnstile.render(turnstileMount, {
          sitekey: cfg.turnstileSiteKey,
          action: "crawler-check",
          theme: "light",
        });
        resolve(widgetId);
      }
      if (window.turnstile) render();
      else {
        var started = Date.now();
        var timer = setInterval(function () {
          if (window.turnstile || Date.now() - started > 8000) {
            clearInterval(timer);
            render();
          }
        }, 100);
      }
    });
  }

  function tokenFromWidget() {
    if (widgetId == null || !window.turnstile) return "";
    try {
      return window.turnstile.getResponse(widgetId) || "";
    } catch {
      return "";
    }
  }

  function resetWidget() {
    if (widgetId == null || !window.turnstile) return;
    try {
      window.turnstile.reset(widgetId);
    } catch {
      /* ignore */
    }
  }

  function groupCrawlers(result) {
    var groups = {
      search: { title: "AI search and citation crawlers", items: [] },
      user: { title: "User-triggered AI fetchers", items: [] },
      training: { title: "Training crawlers and control tokens", items: [] },
    };
    (result.crawlers || []).forEach(function (row) {
      var key =
        row.category === "search" || row.category === "ai_search"
          ? "search"
          : row.category === "user" || row.category === "user_fetch"
            ? "user"
            : "training";
      groups[key].items.push(row);
    });
    return groups;
  }

  function verdictLabel(row) {
    if (row.liveProbe && row.liveProbe.tested === false) {
      return row.robotsAllowed === false ? "Disallowed in robots.txt (no live probe)" : "robots.txt only";
    }
    var v = row.liveProbe && row.liveProbe.verdict;
    if (v === "allowed") return "Allowed";
    if (v === "pay_per_crawl") return "Pay per crawl (402)";
    if (v === "challenged") return "Challenged";
    if (v === "blocked_waf") return "Blocked by WAF";
    if (v === "rate_limited") return "Rate limited";
    if (v === "error_timeout") return "Timeout / error";
    if (row.robotsAllowed === false) return "Disallowed in robots.txt";
    return "Unknown";
  }

  function renderResults(data) {
    if (!results) return;
    var summary = data.summary || {};
    var status = summary.overallStatus || "partial";
    var groups = groupCrawlers(data);
    var groupHtml = Object.keys(groups)
      .map(function (key) {
        var group = groups[key];
        if (!group.items.length) return "";
        var rows = group.items
          .map(function (row) {
            return (
              "<tr><th scope=\"row\">" +
              window.BloomCrawler.escapeHtml(row.name) +
              "</th><td>" +
              window.BloomCrawler.escapeHtml(verdictLabel(row)) +
              "</td></tr>"
            );
          })
          .join("");
        return (
          '<div class="checker-group"><h3>' +
          window.BloomCrawler.escapeHtml(group.title) +
          '</h3><table class="checker-table"><tbody>' +
          rows +
          "</tbody></table></div>"
        );
      })
      .join("");

    var fixesHtml = (data.fixes || [])
      .map(function (fix, index) {
        var body = fix.body || fix.snippet || "";
        return (
          '<article class="checker-fix" data-fix-id="' +
          window.BloomCrawler.escapeHtml(fix.id || "fix-" + index) +
          '"><h3>' +
          window.BloomCrawler.escapeHtml(fix.title || "Fix") +
          "</h3><p>" +
          window.BloomCrawler.escapeHtml(fix.summary || "") +
          "</p>" +
          (body
            ? '<pre class="checker-snippet"><code>' +
              window.BloomCrawler.escapeHtml(body) +
              '</code></pre><button type="button" class="btn btn-secondary btn-sm" data-copy-fix>Copy</button>'
            : "") +
          "</article>"
        );
      })
      .join("");

    var domain = data.domain || "";
    results.hidden = false;
    results.innerHTML =
      '<div class="checker-summary status-' +
      window.BloomCrawler.escapeHtml(status) +
      '"><p class="kicker">Result</p><h2>' +
      window.BloomCrawler.escapeHtml(summary.headline || "Check complete") +
      "</h2><p>" +
      window.BloomCrawler.escapeHtml(summary.detail || data.emailSummary || "") +
      "</p></div>" +
      '<p class="checker-meta">Checked ' +
      window.BloomCrawler.escapeHtml(domain) +
      (data.cached ? " · cached" : "") +
      (data.durationMs != null ? " · " + data.durationMs + " ms" : "") +
      "</p>" +
      '<div class="checker-signals">' +
      '<span>Sitemap: ' +
      (data.sitemap && data.sitemap.found ? "found" : "missing") +
      "</span>" +
      "<span>llms.txt: " +
      (data.llmsTxt && data.llmsTxt.found ? "found" : "missing") +
      "</span>" +
      "<span>Schema: " +
      (data.schema && data.schema.types && data.schema.types.length
        ? data.schema.types.slice(0, 5).join(", ")
        : "none detected") +
      "</span>" +
      "<span>Indexable: " +
      (data.indexability && data.indexability.hasNoindex ? "noindex present" : "ok") +
      "</span></div>" +
      groupHtml +
      '<p class="checker-caveat">Live probes test how your site responds to each crawler User-Agent from our edge network. If your WAF allows these bots only from their official published IP ranges, our probe can show as blocked even though real crawlers from official IPs may pass.</p>' +
      (fixesHtml ? '<div class="checker-fixes"><h2>Copy-paste fixes</h2>' + fixesHtml + "</div>" : "") +
      '<section class="checker-cta panel">' +
      "<h2>Crawler access is step 1. Want to see if AI actually names your company?</h2>" +
      '<div class="section-cta">' +
      '<a class="btn btn-primary" data-crawler-to-snapshot href="/snapshot/?domain=' +
      encodeURIComponent(domain) +
      "&utm_source=crawler_checker&utm_medium=tool_cta\">Get your free AI Visibility Snapshot</a>" +
      '<a class="btn btn-secondary" data-book-call-click data-entry-source="standalone_tool" data-overall-status="' +
      window.BloomCrawler.escapeHtml(status) +
      '" href="https://calendar.app.google/zw5FN51UGRgyidLv7" target="_blank" rel="noopener">Book a call</a>' +
      "</div></section>" +
      '<section class="checker-email panel" data-email-report>' +
      "<h2>Email me this report</h2>" +
      '<form class="snap-form" data-crawler-email-form>' +
      '<label><span class="field-label">Work email</span><input type="email" name="email" required autocomplete="email"></label>' +
      '<label class="hp" aria-hidden="true"><span>Company</span><input type="text" name="company" tabindex="-1" autocomplete="off"></label>' +
      '<input type="hidden" name="domain" value="' +
      window.BloomCrawler.escapeHtml(domain) +
      '">' +
      '<input type="hidden" name="emailSummary" value="' +
      window.BloomCrawler.escapeHtml(data.emailSummary || "") +
      '">' +
      '<div data-turnstile-email></div>' +
      '<div class="field-submit"><button class="btn btn-secondary" type="submit">Email me this report</button>' +
      '<p class="form-error" data-email-error hidden></p></div></form></section>';

    results.querySelectorAll("[data-copy-fix]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var article = btn.closest(".checker-fix");
        var code = article && article.querySelector("code");
        if (!code) return;
        navigator.clipboard.writeText(code.textContent || "").then(function () {
          track("crawler_fix_copied", { fix_id: article.getAttribute("data-fix-id") || "" });
          btn.textContent = "Copied";
        });
      });
    });

    var toSnap = results.querySelector("[data-crawler-to-snapshot]");
    if (toSnap) {
      toSnap.addEventListener("click", function () {
        track("crawler_to_snapshot_click", { overall_status: status });
      });
    }

    results.querySelectorAll("[data-book-call-click]").forEach(function (link) {
      link.addEventListener("click", function () {
        track("book_call_click", {
          entry_source: link.getAttribute("data-entry-source") || "standalone_tool",
          overall_status: link.getAttribute("data-overall-status") || status,
        });
      });
    });

    bindEmailForm(results.querySelector("[data-crawler-email-form]"), status);
  }

  var emailWidgetId = null;

  function bindEmailForm(emailForm, overallStatus) {
    if (!emailForm) return;
    var mount = emailForm.querySelector("[data-turnstile-email]");
    if (mount && window.turnstile && cfg.turnstileSiteKey) {
      emailWidgetId = window.turnstile.render(mount, {
        sitekey: cfg.turnstileSiteKey,
        action: "crawler-email",
        theme: "light",
      });
    }
    if (window.BloomAttribution) {
      window.BloomAttribution.applyHiddenFields(emailForm);
    }
    emailForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var err = emailForm.querySelector("[data-email-error]");
      if (err) {
        err.hidden = true;
        err.textContent = "";
      }
      var attr =
        window.BloomAttribution && typeof window.BloomAttribution.attributionPayload === "function"
          ? window.BloomAttribution.attributionPayload(emailForm)
          : {};
      var token = "";
      if (emailWidgetId != null && window.turnstile) {
        try {
          token = window.turnstile.getResponse(emailWidgetId) || "";
        } catch {
          token = "";
        }
      }
      var payload = Object.assign(
        {
          email: (emailForm.querySelector('[name="email"]') || {}).value || "",
          domain: (emailForm.querySelector('[name="domain"]') || {}).value || "",
          emailSummary: (emailForm.querySelector('[name="emailSummary"]') || {}).value || "",
          company: (emailForm.querySelector('[name="company"]') || {}).value || "",
          turnstileToken: token,
        },
        attr
      );
      try {
        var response = await fetch("/api/crawler-report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok || !data.ok) throw new Error(data.error || "Could not send.");
        track("crawler_email_capture", {
          overall_status: overallStatus,
          source: "crawler_checker",
        });
        emailForm.reset();
        if (err) {
          err.hidden = false;
          err.style.color = "var(--ink)";
          err.textContent = "Sent. Check your inbox shortly.";
        }
      } catch (error) {
        if (err) {
          err.hidden = false;
          err.style.color = "";
          err.textContent = error.message || "Could not send. Try again.";
        }
      } finally {
        if (emailWidgetId != null && window.turnstile) {
          try {
            window.turnstile.reset(emailWidgetId);
          } catch {
            /* ignore */
          }
        }
      }
    });
  }

  // Prefill from ?domain=
  try {
    var params = new URLSearchParams(location.search);
    var domainParam = params.get("domain");
    var input = form.querySelector('[name="domain"]');
    if (domainParam && input) input.value = domainParam;
  } catch {
    /* ignore */
  }

  ensureTurnstile();

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = "";
    }
    var domain = ((form.querySelector('[name="domain"]') || {}).value || "").trim();
    if (!domain) {
      if (errorEl) {
        errorEl.hidden = false;
        errorEl.textContent = "Enter a domain or URL.";
      }
      return;
    }

    await ensureTurnstile();
    var token = tokenFromWidget();
    track("crawler_check_start", {
      entry_source: "standalone_tool",
      has_utm: Boolean(new URLSearchParams(location.search).get("utm_source")),
    });

    if (submit) {
      submit.disabled = true;
      submit.dataset.label = submit.dataset.label || submit.textContent;
      submit.textContent = "Checking…";
    }
    if (results) {
      results.hidden = false;
      results.innerHTML =
        '<div class="precheck-skeleton" aria-hidden="true"><span></span><span></span><span></span></div><p class="precheck-note">Running live crawler checks…</p>';
    }

    try {
      var data = await window.BloomCrawler.runCrawlerCheck({
        domain: domain,
        turnstileToken: token,
        bypassCache: Boolean(form.querySelector('[name="bypass_cache"]:checked')),
      });
      var searchAllowed = (data.crawlers || []).filter(function (row) {
        return (
          (row.category === "search" || row.category === "ai_search") &&
          row.robotsAllowed !== false &&
          (!row.liveProbe || row.liveProbe.verdict === "allowed" || row.liveProbe.tested === false)
        );
      }).length;
      track("crawler_check_complete", {
        overall_status: (data.summary && data.summary.overallStatus) || "partial",
        cached: Boolean(data.cached),
        search_bots_allowed: searchAllowed,
        waf_detected: (data.summary && data.summary.wafDetected) || "none",
        has_llms_txt: Boolean(data.llmsTxt && data.llmsTxt.found),
        has_sitemap: Boolean(data.sitemap && data.sitemap.found),
        has_schema: Boolean(data.schema && data.schema.types && data.schema.types.length),
        duration_ms: data.durationMs || 0,
      });
      renderResults(data);
    } catch (error) {
      track("crawler_check_error", { error_code: error.code || "CHECK_FAILED" });
      if (results) results.hidden = true;
      if (errorEl) {
        errorEl.hidden = false;
        errorEl.textContent = error.message || "Could not check that domain. Try again.";
      }
    } finally {
      resetWidget();
      if (submit) {
        submit.disabled = false;
        submit.textContent = submit.dataset.label || "Check crawler access";
      }
    }
  });
})();

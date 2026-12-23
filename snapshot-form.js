(function () {
  const modal = document.getElementById("snapshot-done");
  const PRECHECK_KEY = "bloom_snapshot_precheck_v1";

  function track(eventName, detail) {
    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: eventName }, detail || {}));
      if (typeof window.gtag === "function") {
        window.gtag("event", eventName, detail || {});
      }
    } catch (error) {
      console.warn("Analytics event failed", error);
    }
  }

  function setLinkedInUserData(email) {
    if (!email || typeof window.lintrk !== "function") return;
    try {
      window.lintrk("setUserData", { email: email });
    } catch (error) {
      console.warn("LinkedIn enhanced matching unavailable", error);
    }
  }

  let lastFocus = null;

  function backgroundRoots() {
    return Array.prototype.filter.call(document.body.children, function (el) {
      return el !== modal;
    });
  }

  function focusableInModal() {
    if (!modal) return [];
    return Array.prototype.filter.call(
      modal.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])'
      ),
      function (el) {
        return !el.hidden && el.getAttribute("aria-hidden") !== "true";
      }
    );
  }

  function showDone() {
    if (!modal) return;
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    backgroundRoots().forEach(function (el) {
      el.setAttribute("inert", "");
    });
    const card = modal.querySelector(".snapshot-modal-card");
    if (card) card.focus();
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    backgroundRoots().forEach(function (el) {
      el.removeAttribute("inert");
    });
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  function onHomePage() {
    const path = location.pathname.replace(/index\.html$/, "");
    return path === "/" || path === "";
  }

  if (modal) {
    modal.querySelectorAll('a[href^="#"]').forEach(function (link) {
      link.addEventListener("click", function () {
        closeModal();
      });
    });

    modal.querySelectorAll('a[href="/"]').forEach(function (link) {
      link.addEventListener("click", function (event) {
        if (!onHomePage()) return;
        event.preventDefault();
        closeModal();
        window.scrollTo(0, 0);
      });
    });

    document.addEventListener("keydown", function (event) {
      if (modal.hidden) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusableInModal();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const card = modal.querySelector(".snapshot-modal-card");
      if (event.shiftKey && (document.activeElement === first || document.activeElement === card)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeModal();
    });
  }

  function normalizeUrl(value) {
    var trimmed = String(value || "").trim();
    if (!trimmed) return "";
    if (/^(javascript|data|vbscript):/i.test(trimmed)) return "";
    trimmed = trimmed.replace(/^\/+/, "");
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return "https://" + trimmed;
  }

  var SNAPSHOT_ERROR =
    "Something went wrong. Email caleb@runbloom.ai and we will send your snapshot.";

  async function send(payload) {
    const response = await fetch("/api/snapshot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(function () {
      return {};
    });
    if (!response.ok || !data.ok) {
      throw new Error(data.error || "Could not send the request. Try again.");
    }
    return true;
  }

  function storePrecheck(state) {
    try {
      sessionStorage.setItem(PRECHECK_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }

  function getTurnstileToken(form) {
    var input = form.querySelector('[name="cf-turnstile-response"]');
    if (input && input.value) return input.value;
    var widget = form.querySelector("[data-turnstile]");
    if (widget && window.turnstile && widget.dataset.widgetId != null) {
      try {
        return window.turnstile.getResponse(Number(widget.dataset.widgetId)) || "";
      } catch {
        return "";
      }
    }
    return "";
  }

  function resetTurnstile(form) {
    var widget = form.querySelector("[data-turnstile]");
    if (!widget || !window.turnstile || widget.dataset.widgetId == null) return;
    try {
      window.turnstile.reset(Number(widget.dataset.widgetId));
    } catch {
      /* ignore */
    }
  }

  function mountTurnstile(form) {
    var mount = form.querySelector("[data-turnstile]");
    var cfg = window.BLOOM_TOOLS || {};
    if (!mount || !cfg.turnstileSiteKey || mount.dataset.widgetId != null) return;
    function render() {
      if (!window.turnstile) return;
      var id = window.turnstile.render(mount, {
        sitekey: cfg.turnstileSiteKey,
        action: "crawler-check",
        theme: "light",
      });
      mount.dataset.widgetId = String(id);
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
  }

  // Prefill URL from ?domain=
  try {
    var params = new URLSearchParams(location.search);
    var domain = params.get("domain");
    if (domain) {
      document.querySelectorAll('[data-snapshot-form] [name="url"]').forEach(function (input) {
        if (!input.value) input.value = domain;
      });
    }
  } catch {
    /* ignore */
  }

  document.querySelectorAll("[data-snapshot-form]").forEach(function (form) {
    const errorEl = form.querySelector("[data-snapshot-error]");
    const submit = form.querySelector('button[type="submit"]');

    if (window.BloomAttribution) {
      window.BloomAttribution.applyHiddenFields(form);
      window.BloomAttribution.bindHeardAbout(form);
    }

    mountTurnstile(form);

    var clientToggle = form.querySelector('[name="for_client"]');
    var clientWrap = form.querySelector("[data-client-site-wrap]");
    if (clientToggle && clientWrap) {
      clientToggle.addEventListener("change", function () {
        clientWrap.hidden = !clientToggle.checked;
        if (!clientToggle.checked) {
          var clientInput = clientWrap.querySelector("input");
          if (clientInput) clientInput.value = "";
        }
      });
    }

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (errorEl) {
        errorEl.hidden = true;
        errorEl.textContent = "";
      }

      const attr =
        window.BloomAttribution && typeof window.BloomAttribution.attributionPayload === "function"
          ? window.BloomAttribution.attributionPayload(form)
          : {};

      const website = normalizeUrl((form.querySelector('[name="url"]') || {}).value || "");
      const email = ((form.querySelector('[name="email"]') || {}).value || "").trim();
      if (!website || !email) {
        if (errorEl) {
          errorEl.hidden = false;
          errorEl.textContent = "Enter a website and a work email.";
          errorEl.focus();
        }
        return;
      }

      var host =
        window.BloomCrawler && typeof window.BloomCrawler.hostnameFromInput === "function"
          ? window.BloomCrawler.hostnameFromInput(website)
          : "";
      var hasPrefilled = Boolean(new URLSearchParams(location.search).get("domain"));
      var turnstileToken = getTurnstileToken(form);

      var payload = Object.assign(
        {
          url: website,
          email: email,
          competitors: ((form.querySelector('[name="competitors"]') || {}).value || "").trim(),
          for_client: !!(clientToggle && clientToggle.checked),
          client_website: normalizeUrl(
            (form.querySelector('[name="client_website"]') || {}).value || ""
          ),
          company: ((form.querySelector('[name="company"]') || {}).value || "").trim(),
        },
        attr
      );

      if (submit) {
        submit.disabled = true;
        submit.setAttribute("aria-busy", "true");
        submit.dataset.label = submit.dataset.label || submit.textContent;
        submit.textContent = "Sending…";
      }

      var checkPromise = null;
      var checkController = null;
      if (host && window.BloomCrawler && window.BloomCrawler.runCrawlerCheck) {
        checkController = typeof AbortController !== "undefined" ? new AbortController() : null;
        var timeoutId = null;
        if (checkController) {
          timeoutId = setTimeout(function () {
            try {
              checkController.abort();
            } catch {
              /* ignore */
            }
          }, 8000);
        }
        track("crawler_check_start", {
          entry_source: "snapshot_precheck",
          has_utm: Boolean(payload.utm_source),
        });
        checkPromise = window.BloomCrawler.runCrawlerCheck({
          domain: host,
          turnstileToken: turnstileToken,
          signal: checkController ? checkController.signal : undefined,
        })
          .then(function (result) {
            if (timeoutId) clearTimeout(timeoutId);
            track("crawler_check_complete", {
              overall_status: (result.summary && result.summary.overallStatus) || "partial",
              cached: Boolean(result.cached),
              search_bots_allowed: (result.crawlers || []).filter(function (row) {
                return row.category === "search" || row.category === "ai_search";
              }).length,
              waf_detected: (result.summary && result.summary.wafDetected) || "none",
              has_llms_txt: Boolean(result.llmsTxt && result.llmsTxt.found),
              has_sitemap: Boolean(result.sitemap && result.sitemap.found),
              has_schema: Boolean(result.schema && result.schema.types && result.schema.types.length),
              duration_ms: result.durationMs || 0,
            });
            return result;
          })
          .catch(function (error) {
            if (timeoutId) clearTimeout(timeoutId);
            track("crawler_check_error", { error_code: error.code || "CHECK_FAILED" });
            return null;
          });
      }

      // Prefer including a summary if the check finishes before the lead email is sent.
      // Wait at most ~1.2s so the lead path stays snappy; never block the full 8s.
      var earlySummary = "";
      if (checkPromise) {
        earlySummary = await Promise.race([
          checkPromise.then(function (result) {
            return (result && result.emailSummary) || "";
          }),
          new Promise(function (resolve) {
            setTimeout(function () {
              resolve("");
            }, 1200);
          }),
        ]);
        if (earlySummary) payload.crawler_summary = earlySummary;
      }

      // Capture an early result if the parallel check already finished.
      var earlyResult = null;
      if (checkPromise) {
        earlyResult = await Promise.race([
          checkPromise,
          new Promise(function (resolve) {
            setTimeout(function () {
              resolve(null);
            }, 50);
          }),
        ]);
      }

      storePrecheck({
        domain: host || website,
        email: email,
        phase: earlyResult ? "ready" : checkPromise ? "loading" : "skipped",
        result: earlyResult || null,
        startedAt: Date.now(),
        needsCheck: Boolean(host) && !earlyResult,
      });

      try {
        await send(payload);
        setLinkedInUserData(payload.email);
        track("snapshot_submit_success", {
          landing_page: payload.landing_page || "",
          utm_source: payload.utm_source || "",
          heard_about: payload.heard_about || "",
          has_prefilled_domain: hasPrefilled,
        });
        track("snapshot_submit", {
          landing_page: payload.landing_page || "",
          utm_source: payload.utm_source || "",
          heard_about: payload.heard_about || "",
        });

        form.reset();
        window.location.assign("/thanks/");
        return;
      } catch (error) {
        track("snapshot_submit_error");
        if (errorEl) {
          errorEl.hidden = false;
          errorEl.textContent = SNAPSHOT_ERROR;
          errorEl.focus();
        }
      } finally {
        resetTurnstile(form);
        if (submit) {
          submit.disabled = false;
          submit.removeAttribute("aria-busy");
          submit.textContent = submit.dataset.label;
        }
      }
    });
  });

  // Thanks-page pre-check: show cached result, or re-run (usually a Worker cache hit).
  var precheckMount = document.querySelector("[data-snapshot-precheck]");
  if (precheckMount && window.BloomCrawler) {
    var saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(PRECHECK_KEY) || "null");
    } catch {
      saved = null;
    }

    function finishSkipped() {
      window.BloomCrawler.renderPrecheckCard(precheckMount, { phase: "skipped" });
    }

    async function runThanksCheck(domain) {
      window.BloomCrawler.renderPrecheckCard(precheckMount, { phase: "loading" });
      var mount = document.querySelector("[data-thanks-turnstile]");
      var cfg = window.BLOOM_TOOLS || {};
      var token = "";
      if (mount && cfg.turnstileSiteKey && window.turnstile) {
        try {
          var wid =
            mount.dataset.widgetId != null
              ? Number(mount.dataset.widgetId)
              : window.turnstile.render(mount, {
                  sitekey: cfg.turnstileSiteKey,
                  action: "crawler-check",
                  theme: "light",
                  size: "invisible",
                });
          mount.dataset.widgetId = String(wid);
          token = window.turnstile.getResponse(wid) || "";
          if (!token && typeof window.turnstile.execute === "function") {
            await new Promise(function (resolve) {
              window.turnstile.execute(wid, { action: "crawler-check" });
              var started = Date.now();
              var timer = setInterval(function () {
                try {
                  token = window.turnstile.getResponse(wid) || "";
                } catch {
                  token = "";
                }
                if (token || Date.now() - started > 4000) {
                  clearInterval(timer);
                  resolve();
                }
              }, 100);
            });
          }
        } catch {
          token = "";
        }
      }

      var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timeoutId = null;
      if (controller) {
        timeoutId = setTimeout(function () {
          try {
            controller.abort();
          } catch {
            /* ignore */
          }
        }, 8000);
      }
      track("crawler_check_start", { entry_source: "snapshot_precheck", has_utm: false });
      try {
        var result = await window.BloomCrawler.runCrawlerCheck({
          domain: domain,
          turnstileToken: token,
          signal: controller ? controller.signal : undefined,
        });
        if (timeoutId) clearTimeout(timeoutId);
        track("crawler_check_complete", {
          overall_status: (result.summary && result.summary.overallStatus) || "partial",
          cached: Boolean(result.cached),
          search_bots_allowed: (result.crawlers || []).filter(function (row) {
            return row.category === "search" || row.category === "ai_search";
          }).length,
          waf_detected: (result.summary && result.summary.wafDetected) || "none",
          has_llms_txt: Boolean(result.llmsTxt && result.llmsTxt.found),
          has_sitemap: Boolean(result.sitemap && result.sitemap.found),
          has_schema: Boolean(result.schema && result.schema.types && result.schema.types.length),
          duration_ms: result.durationMs || 0,
        });
        storePrecheck({
          domain: domain,
          phase: "ready",
          result: result,
          needsCheck: false,
          startedAt: Date.now(),
        });
        window.BloomCrawler.renderPrecheckCard(precheckMount, { phase: "ready", result: result });
      } catch (error) {
        if (timeoutId) clearTimeout(timeoutId);
        track("crawler_check_error", { error_code: error.code || "CHECK_FAILED" });
        finishSkipped();
      }
    }

    if (saved && saved.phase === "ready" && saved.result) {
      window.BloomCrawler.renderPrecheckCard(precheckMount, {
        phase: "ready",
        result: saved.result,
      });
    } else if (saved && saved.domain && saved.needsCheck !== false && saved.phase !== "skipped") {
      runThanksCheck(saved.domain);
    } else if (saved && saved.phase === "skipped") {
      finishSkipped();
    } else {
      precheckMount.hidden = true;
    }

    precheckMount.addEventListener("click", function (event) {
      var link = event.target.closest("[data-book-call-click]");
      if (!link) return;
      track("book_call_click", {
        entry_source: link.getAttribute("data-entry-source") || "snapshot_precheck",
        overall_status: link.getAttribute("data-overall-status") || "",
      });
    });
  }
})();

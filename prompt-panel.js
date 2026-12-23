/**
 * Buyer Prompt Panel template lead form.
 */
(function () {
  var form = document.querySelector("[data-prompt-panel-form]");
  if (!form) return;

  var errorEl = form.querySelector("[data-prompt-error]");
  var success = document.querySelector("[data-prompt-success]");
  var copyBtn = document.querySelector("[data-prompt-copy]");
  var copyNote = document.querySelector("[data-prompt-copy-note]");
  var submit = form.querySelector('button[type="submit"]');
  var turnstileMount = form.querySelector("[data-turnstile]");
  var widgetId = null;
  var cfg = (window.BLOOM_TOOLS || {});

  function track(eventName, detail) {
    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: eventName }, detail || {}));
      if (typeof window.gtag === "function") window.gtag("event", eventName, detail || {});
    } catch (error) {
      console.warn("Analytics event failed", error);
    }
  }

  track("lead_magnet_view", { template_id: "prompt_panel" });

  // Same honeypot pattern as snapshot / book-call forms (bots fill "company").
  function ensureCompanyHoneypot() {
    if (form.querySelector('[name="company"]')) return;
    var label = document.createElement("label");
    label.className = "hp";
    label.setAttribute("aria-hidden", "true");
    label.innerHTML =
      '<span>Company</span><input type="text" name="company" tabindex="-1" autocomplete="off">';
    var turnstile = form.querySelector("[data-turnstile]");
    if (turnstile) form.insertBefore(label, turnstile);
    else form.appendChild(label);
  }
  ensureCompanyHoneypot();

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
          action: "prompt-panel",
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

  if (window.BloomAttribution) {
    window.BloomAttribution.applyHiddenFields(form);
    window.BloomAttribution.bindHeardAbout(form);
  }

  ensureTurnstile();

  document.querySelectorAll("[data-book-call-click]").forEach(function (link) {
    link.addEventListener("click", function () {
      track("book_call_click", { entry_source: "prompt_panel" });
    });
  });

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      track("lead_magnet_copy_click", { template_id: "prompt_panel" });
    });
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = "";
    }

    await ensureTurnstile();
    var token = "";
    if (widgetId != null && window.turnstile) {
      try {
        token = window.turnstile.getResponse(widgetId) || "";
      } catch {
        token = "";
      }
    }

    var attr =
      window.BloomAttribution && typeof window.BloomAttribution.attributionPayload === "function"
        ? window.BloomAttribution.attributionPayload(form)
        : {};

    var payload = Object.assign(
      {
        email: ((form.querySelector('[name="email"]') || {}).value || "").trim(),
        url: ((form.querySelector('[name="url"]') || {}).value || "").trim(),
        heard_about: ((form.querySelector('[name="heard_about"]') || {}).value || "").trim(),
        company: ((form.querySelector('[name="company"]') || {}).value || "").trim(),
        turnstileToken: token,
      },
      attr
    );

    if (!payload.email || !payload.heard_about) {
      if (errorEl) {
        errorEl.hidden = false;
        errorEl.textContent = "Enter a work email and how you heard about us.";
      }
      return;
    }

    if (submit) {
      submit.disabled = true;
      submit.dataset.label = submit.dataset.label || submit.textContent;
      submit.textContent = "Sending…";
    }

    try {
      var response = await fetch("/api/prompt-panel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Could not send. Try again.");
      }

      track("lead_magnet_submit", { template_id: "prompt_panel" });
      form.hidden = true;
      if (success) success.hidden = false;

      if (data.copyReady && data.copyUrl && copyBtn) {
        copyBtn.hidden = false;
        copyBtn.href = data.copyUrl;
        if (copyNote) copyNote.hidden = true;
      } else if (copyNote) {
        copyNote.hidden = false;
        copyNote.textContent =
          "Thanks. Your request is in. We will email the Google Sheet copy link shortly.";
      }
    } catch (error) {
      if (errorEl) {
        errorEl.hidden = false;
        errorEl.textContent = error.message || "Could not send. Try again.";
      }
    } finally {
      if (widgetId != null && window.turnstile) {
        try {
          window.turnstile.reset(widgetId);
        } catch {
          /* ignore */
        }
      }
      if (submit) {
        submit.disabled = false;
        submit.textContent = submit.dataset.label || "Get the Google Sheet Template";
      }
    }
  });
})();

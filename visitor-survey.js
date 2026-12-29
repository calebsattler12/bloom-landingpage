/* Short visitor survey: how they found Bloom, what they asked an AI, who they are.
 * Shows once per visitor, only after real engagement, never over the cookie banner
 * or another modal. Answers go to /api/visitor-survey (emailed through Resend) and
 * to GA4 / the dataLayer as events (skipped if the visitor declined cookies). */
(function () {
  var STORE_KEY = "bloom_visitor_survey_v1";
  var CONSENT_KEY = "bloom_cookie_consent";
  var MIN_VISIBLE_MS = 15000;

  var HEARD = [
    { value: "Google search", label: "Google search" },
    { value: "ChatGPT / AI assistant", label: "ChatGPT or another AI assistant", ai: true },
    { value: "LinkedIn", label: "LinkedIn" },
    { value: "Referral", label: "Someone referred me" },
    { value: "Podcast or event", label: "A podcast or event" },
    { value: "X", label: "X (Twitter)" },
    { value: "Other", label: "Somewhere else", other: true },
  ];

  var ASSISTANTS = ["ChatGPT", "Claude", "Perplexity", "Gemini", "Google AI Overview", "Other"];

  var SEGMENTS = [
    { value: "fractional_firm", label: "Marketer or founder at a fractional leadership firm", role: "Marketer or founder, fractional leadership firm", fit: true },
    { value: "b2b_saas", label: "Marketer or founder at a midsize B2B SaaS company", role: "Marketer or founder, midsize B2B SaaS", fit: true },
    { value: "implementation_partner", label: "Marketer or founder at an implementation partner", role: "Marketer or founder, implementation partner", fit: true },
    { value: "other", label: "None of these", fit: false },
  ];

  var params;
  try {
    params = new URLSearchParams(location.search);
  } catch (error) {
    params = { get: function () { return null; } };
  }
  var forced = params.get("survey") === "1";

  function readFlag() {
    try {
      var v = localStorage.getItem(STORE_KEY);
      if (v) return v;
    } catch (error) {}
    try {
      var m = String(document.cookie || "").match(new RegExp("(?:^|; )" + STORE_KEY + "=([^;]*)"));
      if (m) return decodeURIComponent(m[1]);
    } catch (error) {}
    return null;
  }

  function writeFlag(value) {
    var ok = false;
    try {
      localStorage.setItem(STORE_KEY, value);
      ok = true;
    } catch (error) {}
    try {
      document.cookie = STORE_KEY + "=" + encodeURIComponent(value) + "; path=/; SameSite=Lax; max-age=31536000";
      ok = true;
    } catch (error) {}
    return ok;
  }

  function storageWorks() {
    try {
      localStorage.setItem("__bloom_t", "1");
      localStorage.removeItem("__bloom_t");
      return true;
    } catch (error) {
      return navigator.cookieEnabled === true;
    }
  }

  function looksAutomated() {
    try {
      if (navigator.webdriver) return true;
      var ua = String(navigator.userAgent || "");
      if (!ua) return true;
      return /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|quora link|whatsapp|telegram|vercel|pingdom|uptime|gtmetrix|python|curl|wget|httpclient|scrapy|phantom|puppeteer|playwright|selenium/i.test(ua);
    } catch (error) {
      return true;
    }
  }

  if (!forced) {
    if (readFlag()) return;
    if (looksAutomated()) return;
    if (!storageWorks()) return; // no way to remember it, so do not risk showing it on every page
  }

  function consentDeclined() {
    try {
      return localStorage.getItem(CONSENT_KEY) === "declined";
    } catch (error) {
      return false;
    }
  }

  function track(eventName, detail) {
    if (consentDeclined()) return;
    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: eventName }, detail || {}));
      if (typeof window.gtag === "function") window.gtag("event", eventName, detail || {});
    } catch (error) {}
  }

  /* ---------- engagement gate ---------- */
  var visibleMs = 0;
  var interacted = false;
  var lastTick = Date.now();
  var shown = false;
  var gateTimer = null;

  function markInteraction(event) {
    if (event && event.isTrusted === false) return;
    interacted = true;
  }

  ["scroll", "pointerdown", "touchstart", "keydown", "wheel"].forEach(function (type) {
    window.addEventListener(type, markInteraction, { passive: true, capture: true });
  });
  var moves = 0;
  window.addEventListener(
    "mousemove",
    function (event) {
      if (event.isTrusted === false) return;
      moves += 1;
      if (moves > 8) interacted = true;
    },
    { passive: true }
  );

  function blockingUiOpen() {
    var banner = document.getElementById("cookie-banner");
    if (banner && !banner.hidden) return true;
    if (document.body && document.body.classList.contains("modal-open")) return true;
    var open = document.querySelectorAll(".snapshot-modal:not([hidden])");
    for (var i = 0; i < open.length; i++) {
      if (!open[i].classList.contains("visitor-survey")) return true;
    }
    var panel = document.querySelector("[data-nav-panel].is-open");
    if (panel) return true;
    var active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return true;
    return false;
  }

  function tick() {
    var now = Date.now();
    if (document.visibilityState === "visible") visibleMs += now - lastTick;
    lastTick = now;
    if (shown) return;
    var ready = forced ? visibleMs >= 1500 : visibleMs >= MIN_VISIBLE_MS && interacted;
    if (ready && !blockingUiOpen()) {
      clearInterval(gateTimer);
      show();
    }
  }

  /* ---------- survey UI ---------- */
  var root = null;
  var card = null;
  var lastFocus = null;
  var state = {
    heard_about: "",
    heard_about_other: "",
    ai_assistant: "",
    ai_question: "",
    segment: "",
    snapshot_clicked: false,
    last_step: "",
    close_reason: "",
    outcome: "",
  };
  var sent = false;
  var openedAt = 0;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function heardValue() {
    if (state.heard_about === "Other" && state.heard_about_other) {
      return "Other: " + state.heard_about_other.slice(0, 200);
    }
    return state.heard_about;
  }

  function segmentInfo() {
    for (var i = 0; i < SEGMENTS.length; i++) if (SEGMENTS[i].value === state.segment) return SEGMENTS[i];
    return null;
  }

  function build() {
    root = document.createElement("div");
    root.className = "snapshot-modal visitor-survey";
    root.id = "visitor-survey";
    root.hidden = true;
    root.innerHTML =
      '<div class="snapshot-modal-card book-call-card visitor-survey-card" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="visitor-survey-title">' +
      '<button type="button" class="book-call-close" data-vs-close aria-label="Close and continue to the site">×</button>' +
      '<div class="vs-body" data-vs-body></div>' +
      "</div>";
    document.body.appendChild(root);
    card = root.querySelector(".visitor-survey-card");

    root.querySelector("[data-vs-close]").addEventListener("click", function () {
      close("close_button");
    });
    root.addEventListener("click", function (event) {
      if (event.target === root) close("backdrop");
    });
    root.addEventListener("keydown", onKeydown);
  }

  function progress(stepIndex, total) {
    var dots = "";
    for (var i = 0; i < total; i++) {
      dots += '<span class="vs-dot' + (i <= stepIndex ? " is-on" : "") + '"></span>';
    }
    return '<div class="vs-progress" aria-hidden="true">' + dots + "</div>";
  }

  function render(step) {
    state.last_step = step;
    var body = root.querySelector("[data-vs-body]");
    var html = "";
    var ai = state.heard_about === "ChatGPT / AI assistant";

    if (step === "heard") {
      html =
        progress(0, 3) +
        '<p class="vs-eyebrow">Quick question</p>' +
        '<h2 id="visitor-survey-title">How did you hear about Bloom?</h2>' +
        '<div class="vs-options" role="group" aria-labelledby="visitor-survey-title">' +
        HEARD.map(function (o) {
          return '<button type="button" class="vs-option" data-vs-heard="' + esc(o.value) + '">' + esc(o.label) + "</button>";
        }).join("") +
        "</div>" +
        '<div class="vs-other" data-vs-other-wrap hidden>' +
        '<label class="vs-label" for="vs-other-input">Where did you find us?</label>' +
        '<input id="vs-other-input" type="text" maxlength="200" autocomplete="off" data-vs-other>' +
        '<button type="button" class="btn btn-primary vs-next" data-vs-other-next>Next</button>' +
        "</div>" +
        skipLink("No thanks, take me to the site");
    } else if (step === "ai") {
      html =
        progress(1, 3) +
        '<h2 id="visitor-survey-title">What did you ask the AI?</h2>' +
        '<p class="book-call-lede">We like knowing which questions lead people to us. Type it roughly as you asked it.</p>' +
        '<p class="vs-label" id="vs-assistant-label">Which one?</p>' +
        '<div class="vs-chips" role="group" aria-labelledby="vs-assistant-label">' +
        ASSISTANTS.map(function (a) {
          var on = state.ai_assistant === a;
          return '<button type="button" class="vs-chip' + (on ? " is-on" : "") + '" aria-pressed="' + (on ? "true" : "false") + '" data-vs-assistant="' + esc(a) + '">' + esc(a) + "</button>";
        }).join("") +
        "</div>" +
        '<label class="vs-label" for="vs-question">Your question</label>' +
        '<textarea id="vs-question" rows="3" maxlength="500" placeholder="For example: who can get my firm mentioned in ChatGPT answers?" data-vs-question>' +
        esc(state.ai_question) +
        "</textarea>" +
        '<div class="vs-actions">' +
        '<button type="button" class="btn btn-primary" data-vs-ai-next>Next</button>' +
        '<button type="button" class="vs-text-btn" data-vs-ai-skip>Skip this one</button>' +
        "</div>";
    } else if (step === "segment") {
      html =
        progress(ai ? 2 : 1, ai ? 3 : 2) +
        '<h2 id="visitor-survey-title">Which of these sounds most like you?</h2>' +
        '<div class="vs-options" role="group" aria-labelledby="visitor-survey-title">' +
        SEGMENTS.map(function (s) {
          return '<button type="button" class="vs-option" data-vs-segment="' + esc(s.value) + '">' + esc(s.label) + "</button>";
        }).join("") +
        "</div>" +
        skipLink("Skip and continue to the site");
    } else if (step === "offer") {
      html =
        '<h2 id="visitor-survey-title">Want a free AI snapshot?</h2>' +
        '<p class="book-call-lede">We\u2019ll show you how AI answers your buyers\u2019 questions today and which competitors get named instead. It\u2019s free.</p>' +
        '<div class="vs-actions vs-actions-stack">' +
        '<button type="button" class="btn btn-primary" data-vs-snapshot>Get my free snapshot</button>' +
        '<button type="button" class="btn btn-secondary" data-vs-continue>No thanks, continue to the site</button>' +
        "</div>";
    } else if (step === "thanks") {
      html =
        '<h2 id="visitor-survey-title">Thanks, that helps.</h2>' +
        '<p class="book-call-lede">Enjoy the site.</p>' +
        '<div class="vs-actions vs-actions-stack">' +
        '<button type="button" class="btn btn-primary" data-vs-continue>Continue to the site</button>' +
        "</div>";
    }

    body.innerHTML = html;
    bindStep(step);
    focusFirst(step);
  }

  function skipLink(label) {
    return '<button type="button" class="vs-text-btn vs-skip" data-vs-skip>' + esc(label) + "</button>";
  }

  function bindStep(step) {
    var body = root.querySelector("[data-vs-body]");
    var skip = body.querySelector("[data-vs-skip]");
    if (skip) skip.addEventListener("click", function () { close("skip_" + step); });

    body.querySelectorAll("[data-vs-continue]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        track("survey_continue", { visitor_segment: state.segment, survey_last_step: state.last_step });
        close("continue");
      });
    });

    if (step === "heard") {
      var otherWrap = body.querySelector("[data-vs-other-wrap]");
      var otherInput = body.querySelector("[data-vs-other]");
      body.querySelectorAll("[data-vs-heard]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var value = btn.getAttribute("data-vs-heard");
          body.querySelectorAll("[data-vs-heard]").forEach(function (b) {
            b.classList.toggle("is-on", b === btn);
          });
          state.heard_about = value;
          if (value === "Other") {
            otherWrap.hidden = false;
            otherInput.focus();
            return;
          }
          state.heard_about_other = "";
          track("survey_answer", { survey_step: "heard_about", heard_about: value });
          render(value === "ChatGPT / AI assistant" ? "ai" : "segment");
        });
      });
      function otherNext() {
        state.heard_about_other = String(otherInput.value || "").trim().slice(0, 200);
        track("survey_answer", { survey_step: "heard_about", heard_about: "Other" });
        render("segment");
      }
      body.querySelector("[data-vs-other-next]").addEventListener("click", otherNext);
      otherInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          otherNext();
        }
      });
    } else if (step === "ai") {
      body.querySelectorAll("[data-vs-assistant]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var value = btn.getAttribute("data-vs-assistant");
          state.ai_assistant = state.ai_assistant === value ? "" : value;
          body.querySelectorAll("[data-vs-assistant]").forEach(function (b) {
            var on = b.getAttribute("data-vs-assistant") === state.ai_assistant;
            b.classList.toggle("is-on", on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
          });
        });
      });
      var q = body.querySelector("[data-vs-question]");
      body.querySelector("[data-vs-ai-next]").addEventListener("click", function () {
        state.ai_question = String(q.value || "").trim().slice(0, 500);
        track("survey_answer", {
          survey_step: "ai_question",
          ai_assistant: state.ai_assistant || "(not given)",
          ai_question_given: state.ai_question ? "yes" : "no",
        });
        render("segment");
      });
      body.querySelector("[data-vs-ai-skip]").addEventListener("click", function () {
        state.ai_question = String(q.value || "").trim().slice(0, 500);
        render("segment");
      });
    } else if (step === "segment") {
      body.querySelectorAll("[data-vs-segment]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.segment = btn.getAttribute("data-vs-segment");
          var info = segmentInfo();
          track("survey_answer", { survey_step: "segment", visitor_segment: state.segment });
          track("survey_icp", {
            icp: info && info.fit ? "yes" : "no",
            visitor_segment: state.segment,
          });
          if (info && info.fit) {
            render("offer");
          } else {
            render("thanks");
          }
        });
      });
    } else if (step === "offer") {
      body.querySelector("[data-vs-snapshot]").addEventListener("click", function () {
        state.snapshot_clicked = true;
        track("survey_snapshot_click", { visitor_segment: state.segment, heard_about: state.heard_about });
        close("snapshot");
        goToSnapshot();
      });
    }
  }

  var PREFILL_KEY = "bloom_survey_prefill";

  // Send a fit visitor to the free snapshot form with how they heard about us filled in.
  // On a page that has the snapshot form (the homepage), scroll to it; otherwise open /snapshot/.
  function goToSnapshot() {
    try {
      sessionStorage.setItem(
        PREFILL_KEY,
        JSON.stringify({ heard_about: state.heard_about, heard_about_other: state.heard_about_other, at: Date.now() })
      );
    } catch (error) {}
    var form = document.querySelector("#snapshot [data-snapshot-form]");
    if (form && window.BloomSnapshot && typeof window.BloomSnapshot.applySurveyPrefill === "function") {
      window.BloomSnapshot.applySurveyPrefill();
      var section = document.getElementById("snapshot");
      if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
      var first = form.querySelector('[name="url"]');
      if (first) {
        setTimeout(function () {
          try { first.focus({ preventScroll: true }); } catch (error) { first.focus(); }
        }, 400);
      }
    } else {
      window.location.assign("/snapshot/#form");
    }
  }

  function focusFirst(step) {
    var target;
    if (step === "ai") target = root.querySelector("[data-vs-question]");
    else target = root.querySelector(".vs-option, [data-vs-snapshot], [data-vs-continue]");
    if (target) target.focus({ preventScroll: true });
    else if (card) card.focus({ preventScroll: true });
  }

  function focusables() {
    return Array.prototype.filter.call(
      root.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href]'),
      function (el) {
        return el.offsetParent !== null;
      }
    );
  }

  function onKeydown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      close("escape");
      return;
    }
    if (event.key !== "Tab") return;
    var items = focusables();
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === card)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function backgroundRoots() {
    return Array.prototype.filter.call(document.body.children, function (el) {
      return el !== root && el.tagName !== "SCRIPT";
    });
  }

  function show() {
    if (shown) return;
    shown = true;
    if (!forced) writeFlag("shown");
    build();
    lastFocus = document.activeElement;
    openedAt = Date.now();
    root.hidden = false;
    document.body.classList.add("modal-open");
    backgroundRoots().forEach(function (el) {
      el.setAttribute("inert", "");
    });
    render("heard");
    track("survey_shown", { page_path: location.pathname });
  }

  function close(reason) {
    if (!root || root.hidden) return;
    state.close_reason = reason;
    if (reason === "snapshot") state.outcome = "snapshot";
    else if (reason === "continue") state.outcome = "continue";
    else state.outcome = "closed";
    send();
    if (!forced) writeFlag(state.segment ? "done" : "dismissed");
    track("survey_closed", { survey_last_step: state.last_step, survey_close_reason: reason });
    root.hidden = true;
    document.body.classList.remove("modal-open");
    backgroundRoots().forEach(function (el) {
      el.removeAttribute("inert");
    });
    if (lastFocus && typeof lastFocus.focus === "function" && reason !== "snapshot") {
      try {
        lastFocus.focus({ preventScroll: true });
      } catch (error) {}
    }
  }

  function send() {
    if (sent) return;
    if (!state.heard_about && !state.segment) return;
    sent = true;
    var attr = {};
    try {
      if (window.BloomAttribution && typeof window.BloomAttribution.attributionPayload === "function") {
        attr = window.BloomAttribution.attributionPayload(null);
      }
    } catch (error) {}
    var payload = {
      heard_about: heardValue(),
      ai_assistant: state.ai_assistant,
      ai_question: state.ai_question,
      segment: state.segment,
      snapshot_clicked: state.snapshot_clicked,
      close_reason: state.close_reason,
      last_step: state.last_step,
      outcome: state.outcome,
      page: location.pathname,
      seconds_open: Math.round((Date.now() - openedAt) / 1000),
      test: forced,
      utm_source: attr.utm_source || "",
      utm_medium: attr.utm_medium || "",
      utm_campaign: attr.utm_campaign || "",
      utm_term: attr.utm_term || "",
      utm_content: attr.utm_content || "",
      gclid: attr.gclid || "",
      referrer: attr.referrer || "",
      landing_page: attr.landing_page || "",
    };
    var json = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon("/api/visitor-survey", new Blob([json], { type: "application/json" }))) {
        return;
      }
    } catch (error) {}
    try {
      fetch("/api/visitor-survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: json,
        keepalive: true,
      }).catch(function () {});
    } catch (error) {}
  }

  // If they leave mid-survey with an answer, still send what we have.
  window.addEventListener("pagehide", function () {
    if (root && !root.hidden) {
      // Snapshot clicks are recorded before close; here we only flush partial answers.
      if (!state.outcome) state.outcome = "left_mid_survey";
      send();
    }
  });

  function start() {
    lastTick = Date.now();
    gateTimer = setInterval(tick, 500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

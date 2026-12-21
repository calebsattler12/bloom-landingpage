(function () {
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

  if (location.pathname.indexOf("/snapshot/sample") === 0) {
    track("sample_report_view");
  }

  const toggle = document.querySelector("[data-nav-toggle]");
  const panel = document.querySelector("[data-nav-panel]");
  if (toggle && panel) {
    function setOpen(open) {
      panel.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Menu");
    }

    toggle.addEventListener("click", function () {
      const open = !panel.classList.contains("is-open");
      setOpen(open);
      if (open) {
        const first = panel.querySelector("a");
        if (first) first.focus();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && panel.classList.contains("is-open")) {
        setOpen(false);
        toggle.focus();
      }
    });

    panel.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        setOpen(false);
      });
    });
  }

  const logoRows = document.querySelectorAll("[data-logo-row]");
  if (logoRows.length && Array.isArray(window.BLOOM_CLIENT_LOGOS) && window.BLOOM_CLIENT_LOGOS.length) {
    logoRows.forEach(function (row) {
      row.innerHTML = "";
      function appendSet(ariaHidden) {
        window.BLOOM_CLIENT_LOGOS.forEach(function (logo) {
          const img = document.createElement("img");
          img.src = logo.src;
          img.alt = ariaHidden ? "" : (logo.alt || "");
          if (ariaHidden) img.setAttribute("aria-hidden", "true");
          img.loading = "lazy";
          img.decoding = "async";
          const h = logo.display || 40;
          img.height = h;
          img.width = logo.width && logo.height ? Math.round(h * logo.width / logo.height) : h;
          img.style.height = h + "px";
          row.appendChild(img);
        });
      }
      appendSet(false);
    });
  } else {
    document.querySelectorAll("[data-logo-row]").forEach(function (row) {
      row.innerHTML = "";
    });
  }

  document.querySelectorAll("[data-faq] details").forEach(function (item) {
    item.addEventListener("toggle", function () {
      if (!item.open) return;
      item.parentElement.querySelectorAll("details").forEach(function (other) {
        if (other !== item) other.open = false;
      });
    });
  });

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.querySelectorAll("[data-logo-marquee]").forEach(function (marquee) {
      marquee.removeAttribute("tabindex");
    });
  }

  var CONSENT_KEY = "bloom_cookie_consent";
  var banner = null;

  function getConsent() {
    try {
      return localStorage.getItem(CONSENT_KEY);
    } catch (error) {
      return null;
    }
  }

  function setConsent(value) {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch (error) {
    }
  }

  function hideBanner() {
    if (!banner) return;
    banner.hidden = true;
    banner.setAttribute("aria-hidden", "true");
  }

  function showBanner() {
    if (!banner) buildBanner();
    if (!banner) return;
    banner.hidden = false;
    banner.setAttribute("aria-hidden", "false");
    var accept = banner.querySelector("[data-cookie-accept]");
    if (accept) accept.focus();
  }

  function buildBanner() {
    if (banner) return;
    banner = document.createElement("div");
    banner.className = "cookie-banner";
    banner.id = "cookie-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-modal", "false");
    banner.setAttribute("aria-labelledby", "cookie-banner-title");
    banner.setAttribute("aria-describedby", "cookie-banner-desc");
    banner.hidden = true;
    banner.innerHTML =
      '<div class="cookie-banner-inner">' +
        '<div class="cookie-banner-copy">' +
          '<p class="cookie-banner-title" id="cookie-banner-title">Cookie preferences</p>' +
          '<p class="cookie-banner-desc" id="cookie-banner-desc">' +
            'runbloom.ai uses cookies and similar technologies for analytics, advertising, and website visitor identification. ' +
            'See our <a href="/privacy/">Privacy Policy</a>.' +
          "</p>" +
        "</div>" +
        '<div class="cookie-banner-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-cookie-decline>Decline</button>' +
          '<button type="button" class="btn btn-accent btn-sm" data-cookie-accept>Accept</button>' +
        "</div>" +
      "</div>";
    document.body.appendChild(banner);

    banner.querySelector("[data-cookie-accept]").addEventListener("click", function () {
      setConsent("accepted");
      hideBanner();
    });
    banner.querySelector("[data-cookie-decline]").addEventListener("click", function () {
      setConsent("declined");
      hideBanner();
    });
  }

  window.bloomOpenCookiePreferences = function () {
    showBanner();
  };

  document.querySelectorAll("[data-cookie-preferences]").forEach(function (el) {
    el.addEventListener("click", function (event) {
      event.preventDefault();
      showBanner();
    });
  });

  var existing = getConsent();
  if (existing !== "accepted" && existing !== "declined") {
    buildBanner();
    showBanner();
  }

})();

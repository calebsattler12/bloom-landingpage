(function (global) {
  var EMAIL = "caleb@runbloom.ai";
  var FETCH_TIMEOUT_MS = 20000;
  var USER_ERROR = "Could not send the request. Try again.";

  function endpoint() {
    return "https://formsubmit.co/ajax/" + encodeURIComponent(EMAIL);
  }

  function clean(value, max) {
    return String(value || "")
      .trim()
      .slice(0, max || 300);
  }

  function normalizeUrl(value) {
    var trimmed = String(value || "").trim();
    if (!trimmed) return "";
    if (/^(javascript|data|vbscript):/i.test(trimmed)) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return "https://" + trimmed;
  }

  function attributionFields(attr, heardFallback) {
    var src = attr || {};
    return {
      utm_source: clean(src.utm_source, 120) || "(none)",
      utm_medium: clean(src.utm_medium, 120) || "(none)",
      utm_campaign: clean(src.utm_campaign, 120) || "(none)",
      utm_term: clean(src.utm_term, 120) || "(none)",
      utm_content: clean(src.utm_content, 120) || "(none)",
      gclid: clean(src.gclid, 200) || "(none)",
      referrer: clean(src.referrer, 500) || "(none)",
      landing_page: clean(src.landing_page, 300) || "(none)",
      heard_about: clean(src.heard_about, 300) || heardFallback || "(not provided)",
    };
  }

  function honeyFilled(company) {
    return Boolean(String(company || "").trim());
  }

  function buildSnapshotPayload(input) {
    var email = clean(input.email, 200).toLowerCase();
    var website = normalizeUrl(input.url || input.website);
    var competitors = clean(input.competitors, 300);
    var attr = attributionFields(input);
    var message = [
      "New free snapshot request",
      "Website: " + website,
      "Email: " + email,
      "Competitors: " + (competitors || "(not provided)"),
      "Heard about: " + attr.heard_about,
      "",
      "Attribution",
      "utm_source: " + attr.utm_source,
      "utm_medium: " + attr.utm_medium,
      "utm_campaign: " + attr.utm_campaign,
      "utm_term: " + attr.utm_term,
      "utm_content: " + attr.utm_content,
      "gclid: " + attr.gclid,
      "referrer: " + attr.referrer,
      "landing_page: " + attr.landing_page,
    ].join("\n");

    return Object.assign(
      {
        _subject: "New free snapshot request",
        _template: "table",
        _captcha: "false",
        _honey: "",
        email: email,
        website: website,
        competitors: competitors || "(not provided)",
        source: "runbloom.ai free snapshot",
        message: message,
      },
      attr
    );
  }

  function buildLoomPayload(input) {
    var name = clean(input.name, 120);
    var email = clean(input.email, 200).toLowerCase();
    var website = normalizeUrl(input.url || input.website);
    var attr = attributionFields(input);
    var message = [
      "New Loom teardown request",
      "Name: " + name,
      "Website: " + website,
      "Email: " + email,
      "Heard about: " + attr.heard_about,
      "",
      "Attribution",
      "utm_source: " + attr.utm_source,
      "utm_medium: " + attr.utm_medium,
      "utm_campaign: " + attr.utm_campaign,
      "utm_term: " + attr.utm_term,
      "utm_content: " + attr.utm_content,
      "gclid: " + attr.gclid,
      "referrer: " + attr.referrer,
      "landing_page: " + attr.landing_page,
    ].join("\n");

    return Object.assign(
      {
        _subject: "New Loom teardown request",
        _template: "table",
        _captcha: "false",
        _honey: "",
        name: name,
        email: email,
        website: website,
        source: "runbloom.ai loom teardown",
        message: message,
      },
      attr
    );
  }

  function buildBookCallPayload(input) {
    var website = normalizeUrl(input.url || input.website);
    var role = clean(input.role, 120);
    var helpWith = clean(input.help_with || input.helpWith, 500);
    var attr = attributionFields(input, "(not provided)");
    var message = [
      "New book-a-call qualifier",
      "Website: " + website,
      "Role: " + role,
      "Help with: " + helpWith,
      "Heard about: " + attr.heard_about,
      "",
      "Attribution",
      "utm_source: " + attr.utm_source,
      "utm_medium: " + attr.utm_medium,
      "utm_campaign: " + attr.utm_campaign,
      "utm_term: " + attr.utm_term,
      "utm_content: " + attr.utm_content,
      "gclid: " + attr.gclid,
      "referrer: " + attr.referrer,
      "landing_page: " + attr.landing_page,
      "heard_about: " + attr.heard_about,
    ].join("\n");

    return Object.assign(
      {
        _subject: "New book-a-call qualifier",
        _template: "table",
        _captcha: "false",
        _honey: "",
        website: website,
        role: role,
        help_with: helpWith,
        source: "runbloom.ai book a call",
        message: message,
      },
      attr
    );
  }

  async function send(payload, options) {
    var formName = (options && options.formName) || "form";
    var timeoutMs = (options && options.timeoutMs) || FETCH_TIMEOUT_MS;
    var controller = new AbortController();
    var timedOut = false;
    var timer = setTimeout(function () {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      var response;
      try {
        response = await fetch(endpoint(), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } catch (networkError) {
        console.error("Formsubmit network error", formName, networkError);
        if (timedOut || (networkError && networkError.name === "AbortError")) {
          throw new Error(USER_ERROR);
        }
        throw new Error(USER_ERROR);
      }

      var text;
      try {
        text = await response.text();
      } catch (readError) {
        console.error("Formsubmit response read failed", formName, readError);
        throw new Error(USER_ERROR);
      }

      var data;
      try {
        data = text ? JSON.parse(text) : {};
      } catch (parseError) {
        console.error("Formsubmit JSON parse failed", formName, parseError);
        throw new Error(USER_ERROR);
      }

      var okSuccess = data.success === true || data.success === "true";
      if (!response.ok || !okSuccess) {
        console.error("Formsubmit rejected request", formName, response.status, data);
        throw new Error(USER_ERROR);
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  global.BloomFormsubmit = {
    EMAIL: EMAIL,
    FETCH_TIMEOUT_MS: FETCH_TIMEOUT_MS,
    endpoint: endpoint,
    clean: clean,
    normalizeUrl: normalizeUrl,
    honeyFilled: honeyFilled,
    attributionFields: attributionFields,
    buildSnapshotPayload: buildSnapshotPayload,
    buildLoomPayload: buildLoomPayload,
    buildBookCallPayload: buildBookCallPayload,
    send: send,
  };
})(window);

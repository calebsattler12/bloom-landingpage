function clean(value, max) {
  return String(value || "")
    .trim()
    .slice(0, max || 300);
}

export function attributionFields(body) {
  return [
    { label: "Heard about", value: clean(body.heard_about, 300) || "(not provided)" },
    { label: "utm_source", value: clean(body.utm_source, 120) || "(none)" },
    { label: "utm_medium", value: clean(body.utm_medium, 120) || "(none)" },
    { label: "utm_campaign", value: clean(body.utm_campaign, 120) || "(none)" },
    { label: "utm_term", value: clean(body.utm_term, 120) || "(none)" },
    { label: "utm_content", value: clean(body.utm_content, 120) || "(none)" },
    { label: "gclid", value: clean(body.gclid, 200) || "(none)" },
    { label: "referrer", value: clean(body.referrer, 500) || "(none)" },
    { label: "landing_page", value: clean(body.landing_page, 300) || "(none)" },
  ];
}

export function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return {};
}

export function normalizeUrl(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function cleanField(value, max) {
  return clean(value, max);
}

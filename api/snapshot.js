import { sendLeadEmail } from "./_lib/send-lead.js";

function parseBody(req) {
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

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeUrl(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function clean(value, max) {
  return String(value || "").trim().slice(0, max || 300);
}

function attributionFields(body) {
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

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const body = parseBody(req);
  if (body.company) {
    return res.status(200).json({ ok: true });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const website = normalizeUrl(body.url || body.website);
  const competitors = String(body.competitors || "").trim().slice(0, 300);
  const forClient = body.for_client === true || body.for_client === "yes" || body.for_client === "true";
  const clientWebsite = normalizeUrl(body.client_website);
  if (!isEmail(email) || !website) {
    return res.status(400).json({ ok: false, error: "Enter a website URL and email." });
  }

  try {
    const result = await sendLeadEmail({
      subject: forClient ? "New free snapshot request (for a client)" : "New free snapshot request",
      replyTo: email,
      fields: [
        { label: "Website", value: website },
        { label: "Email", value: email },
        { label: "Competitors", value: competitors || "(not provided)" },
        { label: "For a client", value: forClient ? "Yes" : "No" },
        { label: "Client website", value: clientWebsite || "(not provided)" },
        ...attributionFields(body),
        { label: "source", value: "runbloom.ai free snapshot" },
      ],
    });

    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Snapshot request failed", error);
    return res.status(502).json({ ok: false, error: "Could not send the request. Try again." });
  }
}

import { sendLeadEmail } from "./_lib/send-lead.js";
import { attributionFields, cleanField, normalizeUrl, parseBody } from "./_lib/attribution.js";
import { verifyTurnstile } from "./_lib/turnstile.js";

const DEFAULT_SHEET_COPY_URL =
  "https://docs.google.com/spreadsheets/d/1TkUwHkqN7XKiq2JSm6f4mwYef0d0YASUdUm7z_Y4RH8/copy";
const PLACEHOLDER_COPY = "REPLACE_WITH_SHEET_COPY_URL";

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function sheetCopyUrl() {
  const fromEnv = String(process.env.PROMPT_PANEL_SHEET_COPY_URL || "").trim();
  if (fromEnv && fromEnv !== PLACEHOLDER_COPY) return fromEnv;
  return DEFAULT_SHEET_COPY_URL;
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

  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  const website = normalizeUrl(body.url || body.website);
  const heardAbout = cleanField(body.heard_about, 300);
  if (!isEmail(email) || !heardAbout) {
    return res.status(400).json({
      ok: false,
      error: "Enter a work email and how you heard about us.",
    });
  }

  const turnstile = await verifyTurnstile({
    token: body.turnstileToken || body["cf-turnstile-response"],
    action: "prompt-panel",
    remoteip: req.headers["x-forwarded-for"] || req.headers["x-real-ip"],
  });
  if (!turnstile.ok) {
    return res.status(403).json({ ok: false, error: turnstile.error });
  }

  const copyUrl = sheetCopyUrl();
  const copyReady = Boolean(copyUrl) && copyUrl !== PLACEHOLDER_COPY;

  try {
    const result = await sendLeadEmail({
      subject: "New prompt panel template request",
      replyTo: email,
      fields: [
        { label: "Email", value: email },
        { label: "Website", value: website || "(not provided)" },
        { label: "Sheet copy URL", value: copyReady ? copyUrl : "(not configured yet)" },
        ...attributionFields(body),
        { label: "source", value: "prompt_panel" },
      ],
    });

    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }

    return res.status(200).json({
      ok: true,
      copyUrl: copyReady ? copyUrl : null,
      copyReady,
    });
  } catch (error) {
    console.error("Prompt panel request failed", error);
    return res.status(502).json({ ok: false, error: "Could not send the request. Try again." });
  }
}

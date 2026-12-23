import { sendLeadEmail } from "./_lib/send-lead.js";
import { attributionFields, cleanField, parseBody } from "./_lib/attribution.js";
import { verifyTurnstile } from "./_lib/turnstile.js";

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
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
  const domain = cleanField(body.domain, 200);
  const emailSummary = cleanField(body.emailSummary || body.email_summary, 4000);
  if (!isEmail(email) || !domain) {
    return res.status(400).json({ ok: false, error: "Enter a work email and domain." });
  }

  const turnstile = await verifyTurnstile({
    token: body.turnstileToken || body["cf-turnstile-response"],
    action: "crawler-email",
    remoteip: req.headers["x-forwarded-for"] || req.headers["x-real-ip"],
  });
  if (!turnstile.ok) {
    return res.status(403).json({ ok: false, error: turnstile.error });
  }

  try {
    const result = await sendLeadEmail({
      subject: "Crawler checker report request",
      replyTo: email,
      fields: [
        { label: "Email", value: email },
        { label: "Domain", value: domain },
        { label: "Report summary", value: emailSummary || "(not provided)" },
        ...attributionFields(body),
        { label: "source", value: "crawler_checker" },
      ],
    });

    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Crawler report request failed", error);
    return res.status(502).json({ ok: false, error: "Could not send the request. Try again." });
  }
}

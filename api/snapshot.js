import { sendLeadEmail } from "./_lib/send-lead.js";
import { attributionFields, cleanField, normalizeUrl, parseBody } from "./_lib/attribution.js";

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

  const email = String(body.email || "").trim().toLowerCase();
  const website = normalizeUrl(body.url || body.website);
  const competitors = String(body.competitors || "").trim().slice(0, 300);
  const crawlerSummary = cleanField(body.crawler_summary || body.crawlerSummary, 4000);
  const forClient = body.for_client === true || body.for_client === "yes" || body.for_client === "true";
  const clientWebsite = normalizeUrl(body.client_website);
  if (!isEmail(email) || !website) {
    return res.status(400).json({ ok: false, error: "Enter a website URL and email." });
  }

  try {
    const fields = [
      { label: "Website", value: website },
      { label: "Email", value: email },
      { label: "Competitors", value: competitors || "(not provided)" },
      { label: "For a client", value: forClient ? "Yes" : "No" },
      { label: "Client website", value: clientWebsite || "(not provided)" },
    ];
    if (crawlerSummary) {
      fields.push({ label: "Crawler pre-check", value: crawlerSummary });
    }
    fields.push(...attributionFields(body), { label: "source", value: "runbloom.ai free snapshot" });

    const result = await sendLeadEmail({
      subject: forClient ? "New free snapshot request (for a client)" : "New free snapshot request",
      replyTo: email,
      fields,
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

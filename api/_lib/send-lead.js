const DEFAULT_FROM = "Bloom Forms <forms@runbloom.ai>";
const CLIENT_ERROR = "Could not send the request. Try again.";

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function fieldsToText(fields) {
  return fields
    .map(({ label, value }) => `${label}: ${value == null || value === "" ? "" : String(value)}`)
    .join("\n");
}

export function fieldsToHtmlTable(fields) {
  const rows = fields
    .map(({ label, value }) => {
      const display = value == null || value === "" ? "" : String(value);
      return `<tr><th align="left" style="padding:6px 12px 6px 0;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</th><td style="padding:6px 0;vertical-align:top;">${escapeHtml(display)}</td></tr>`;
    })
    .join("");
  return `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.45;color:#0B0B0F;">${rows}</table>`;
}

function resendErrorMessage(payload) {
  if (!payload || typeof payload !== "object") return "Unknown Resend error";
  if (typeof payload.message === "string" && payload.message) return payload.message;
  if (payload.error && typeof payload.error === "object" && typeof payload.error.message === "string") {
    return payload.error.message;
  }
  if (typeof payload.error === "string" && payload.error) return payload.error;
  return "Unknown Resend error";
}

/**
 * Send a lead notification through Resend.
 * @param {{ subject: string, fields: Array<{ label: string, value: string }>, replyTo?: string, fetchImpl?: typeof fetch }} options
 * @returns {Promise<{ ok: true, id: string } | { ok: false, status: number, error: string }>}
 */
export async function sendLeadEmail({ subject, fields, replyTo, fetchImpl } = {}) {
  const apiKey = String(process.env.RESEND_API_KEY || "").trim();
  const notifyEmail = String(process.env.NOTIFY_EMAIL || "").trim();
  const from = String(process.env.LEADS_FROM_EMAIL || DEFAULT_FROM).trim() || DEFAULT_FROM;
  const doFetch = fetchImpl || globalThis.fetch;

  if (!apiKey) {
    console.error("RESEND_API_KEY is not configured");
    return { ok: false, status: 500, error: CLIENT_ERROR };
  }

  if (!notifyEmail || !isEmail(notifyEmail)) {
    console.error("NOTIFY_EMAIL is not configured");
    return { ok: false, status: 500, error: CLIENT_ERROR };
  }

  if (!subject || !Array.isArray(fields) || fields.length === 0) {
    console.error("Lead email missing subject or fields");
    return { ok: false, status: 500, error: CLIENT_ERROR };
  }

  const payload = {
    from,
    to: [notifyEmail],
    subject,
    html: fieldsToHtmlTable(fields),
    text: fieldsToText(fields),
  };

  const reply = String(replyTo || "").trim().toLowerCase();
  if (reply && isEmail(reply)) {
    payload.reply_to = reply;
  }

  try {
    const response = await doFetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    let data = null;
    const raw = await response.text();
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
    }

    const id = data && typeof data.id === "string" ? data.id : "";
    if (!response.ok || !id) {
      console.error("Notify failed", response.status, resendErrorMessage(data));
      return { ok: false, status: 502, error: CLIENT_ERROR };
    }

    return { ok: true, id };
  } catch (error) {
    console.error("Notify failed", error && error.message ? error.message : error);
    return { ok: false, status: 502, error: CLIENT_ERROR };
  }
}

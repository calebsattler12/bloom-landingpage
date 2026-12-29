import { sendLeadEmail } from "./_lib/send-lead.js";

const HEARD = new Set([
  "Google search",
  "ChatGPT / AI assistant",
  "LinkedIn",
  "X",
  "Referral",
  "Podcast or event",
  "Other",
]);

const ASSISTANTS = new Set(["ChatGPT", "Claude", "Perplexity", "Gemini", "Google AI Overview", "Other"]);

const SEGMENTS = {
  fractional_firm: "Marketer or founder at a fractional leadership firm",
  b2b_saas: "Marketer or founder at a midsize B2B SaaS company",
  implementation_partner: "Marketer or founder at an implementation partner",
  other: "None of these",
};

const SHORT_SEGMENT = {
  fractional_firm: "fractional firm",
  b2b_saas: "B2B SaaS",
  implementation_partner: "implementation partner",
  other: "not a fit",
};

const ICP_SEGMENTS = new Set(["fractional_firm", "b2b_saas", "implementation_partner"]);

const OUTCOMES = new Set(["snapshot", "book_call", "continue", "closed", "left_mid_survey"]);

const CLOSE_REASONS = new Set([
  "close_button",
  "backdrop",
  "escape",
  "continue",
  "snapshot",
  "book_call",
  "skip_heard",
  "skip_segment",
]);

const LAST_STEPS = new Set(["heard", "ai", "segment", "offer", "thanks"]);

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

function clean(value, max) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max || 300);
}

function heardAbout(value) {
  const v = clean(value, 220);
  if (HEARD.has(v)) return v;
  if (v.startsWith("Other: ")) return v;
  return "";
}

function allowed(value, set, max) {
  const v = clean(value, max);
  return set.has(v) ? v : "";
}

function icpFromSegment(segmentKey) {
  if (ICP_SEGMENTS.has(segmentKey)) return "yes";
  if (segmentKey === "other") return "no";
  return "unknown";
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const body = parseBody(req);
  if (body.company) return res.status(204).end();

  const heard = heardAbout(body.heard_about);
  const segmentKey = Object.prototype.hasOwnProperty.call(SEGMENTS, body.segment) ? body.segment : "";
  const assistant = ASSISTANTS.has(clean(body.ai_assistant, 40)) ? clean(body.ai_assistant, 40) : "";
  const question = clean(body.ai_question, 500);
  const snapshot = body.snapshot_clicked === true;
  const bookCall = body.book_call_clicked === true;
  const isTest = body.test === true;
  const outcome = allowed(body.outcome, OUTCOMES, 40);
  const closeReason = allowed(body.close_reason, CLOSE_REASONS, 40);
  const lastStep = allowed(body.last_step, LAST_STEPS, 40);

  if (!heard && !segmentKey) return res.status(204).end();

  const subjectParts = [heard ? heard.replace(/^Other: .*/, "Other") : "no source"];
  if (segmentKey) subjectParts.push(SHORT_SEGMENT[segmentKey]);
  if (snapshot) subjectParts.push("clicked free snapshot");
  if (bookCall) subjectParts.push("clicked Book a call");
  const subject = `${isTest ? "[Test] " : ""}Site survey: ${subjectParts.join(", ")}`;

  try {
    const result = await sendLeadEmail({
      subject,
      fields: [
        { label: "Heard about", value: heard || "(skipped)" },
        { label: "AI assistant", value: assistant || (heard === "ChatGPT / AI assistant" ? "(not given)" : "n/a") },
        { label: "AI question", value: question || (heard === "ChatGPT / AI assistant" ? "(not given)" : "n/a") },
        { label: "Who they are", value: segmentKey ? SEGMENTS[segmentKey] : "(skipped)" },
        { label: "Clicked free snapshot", value: snapshot ? "yes (sent to the snapshot form; a snapshot request email follows if they submit it)" : "no" },
        { label: "ICP", value: icpFromSegment(segmentKey) },
        { label: "Outcome", value: outcome || "(none)" },
        { label: "Close reason", value: closeReason || "(none)" },
        { label: "Last step", value: lastStep || "(none)" },
        { label: "Page", value: clean(body.page, 300) || "(none)" },
        { label: "Seconds in survey", value: clean(body.seconds_open, 10) || "(none)" },
        { label: "utm_source", value: clean(body.utm_source, 120) || "(none)" },
        { label: "utm_medium", value: clean(body.utm_medium, 120) || "(none)" },
        { label: "utm_campaign", value: clean(body.utm_campaign, 120) || "(none)" },
        { label: "referrer", value: clean(body.referrer, 500) || "(none)" },
        { label: "landing_page", value: clean(body.landing_page, 300) || "(none)" },
        { label: "source", value: isTest ? "runbloom.ai visitor survey (test, ?survey=1)" : "runbloom.ai visitor survey" },
      ],
    });

    if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Visitor survey failed", error);
    return res.status(502).json({ ok: false, error: "Could not save the answers." });
  }
}

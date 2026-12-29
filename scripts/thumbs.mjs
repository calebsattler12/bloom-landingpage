/**
 * Knowledge hub card thumbnails, drawn as inline SVG in the site's style.
 *
 * Every card on /knowledge/ opens with a 320x180 drawing of what the piece covers.
 * The hand-written cards and the board publisher (scripts/publish-article.mjs) both
 * use these helpers, so a new piece never ships with an empty or half-drawn card.
 *
 *   import { cardThumb, compareThumb, listThumb } from "./thumbs.mjs";
 *
 * Colors: ink #0B0B0F, slate #5E6272, soft #F4F5F8, line #DDE0E8, mid #C9CDD8,
 * Bloom Blue #3355FF as the one accent per drawing.
 */

const INK = "#0B0B0F";
const SLATE = "#5E6272";
const SOFT = "#F4F5F8";
const LINE = "#DDE0E8";
const MID = "#C9CDD8";
const BLUE = "#3355FF";
const SANS = "Geist, system-ui, sans-serif";
const MONO = "&quot;Geist Mono&quot;, ui-monospace, monospace";

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const n = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10));

function text(x, y, s, { size = 12, weight = 400, fill = INK, anchor = "start", mono = false } = {}) {
  return `<text x="${n(x)}" y="${n(y)}" font-family="${mono ? MONO : SANS}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(s)}</text>`;
}

function rect(x, y, w, h, rx, fill, stroke) {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(rx)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="1"` : ""}/>`;
}

function wrap(svg) {
  return `<div class="kh-thumb" aria-hidden="true"><svg viewBox="0 0 320 180" width="320" height="180" focusable="false" aria-hidden="true">${svg}</svg></div>`;
}

/** Rough width of Geist text, used to keep labels inside their box. */
function textWidth(s, size, weight = 400) {
  return String(s).length * size * (weight >= 500 ? 0.56 : 0.53);
}

function fit(s, size, max, weight) {
  let out = String(s).trim();
  if (textWidth(out, size, weight) <= max) return out;
  const words = out.split(/\s+/);
  while (words.length > 1 && textWidth(words.join(" "), size, weight) > max) words.pop();
  out = words.join(" ");
  return textWidth(out, size, weight) <= max ? out : out.slice(0, Math.floor(max / (size * 0.56)));
}

/* ---------- small icons, each drawn around a center point (about 80x56) ---------- */

const icons = {
  /** Software dashboard: sidebar plus two panels. */
  dashboard(cx, cy) {
    const x = cx - 36, y = cy - 26;
    return rect(x, y, 72, 52, 4, "#fff", LINE) + rect(x + 6, y + 6, 18, 40, 2, SOFT) + rect(x + 28, y + 6, 32, 16, 2, SOFT) + rect(x + 28, y + 26, 32, 20, 2, SOFT);
  },
  /** Visibility tracker: a line chart in a window. */
  chart(cx, cy) {
    const x = cx - 36, y = cy - 26;
    const pts = [[8, 40], [22, 30], [34, 34], [48, 18], [64, 12]].map(([a, b]) => `${n(x + a)},${n(y + b)}`).join(" ");
    return rect(x, y, 72, 52, 4, "#fff", LINE) + `<polyline points="${pts}" fill="none" stroke="${SLATE}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  },
  /** SaaS product: a browser window with a grid of app tiles. */
  apps(cx, cy) {
    const x = cx - 36, y = cy - 26;
    let s = rect(x, y, 72, 52, 4, "#fff", LINE);
    s += `<line x1="${n(x)}" y1="${n(y + 11)}" x2="${n(x + 72)}" y2="${n(y + 11)}" stroke="${LINE}"/>`;
    s += [0, 1, 2].map((i) => `<circle cx="${n(x + 7 + i * 6)}" cy="${n(y + 5.5)}" r="1.8" fill="${MID}"/>`).join("");
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) s += rect(x + 8 + c * 20, y + 17 + r * 15, 16, 11, 2, SOFT);
    return s;
  },
  /** Bloom's output: a stack of finished pages with a blue heading. */
  pages(cx, cy) {
    const x = cx - 31, y = cy - 32;
    let s = "";
    for (let i = 0; i < 3; i++) s += rect(x + i * 7, y + i * 5, 44, 54, 4, "#fff", LINE);
    const px = x + 14, py = y + 10;
    s += rect(px + 7, py + 5, 22, 4, 2, BLUE);
    s += [30, 26, 30, 20].map((w, i) => rect(px + 7, py + 15 + i * 7, w, 3, 2, LINE)).join("");
    return s;
  },
  /** Search box. */
  search(cx, cy) {
    const x = cx - 40, y = cy - 12;
    return rect(x, y, 80, 24, 12, "#fff", LINE)
      + `<circle cx="${n(x + 14)}" cy="${n(y + 11)}" r="5" fill="none" stroke="${SLATE}" stroke-width="1.4"/>`
      + `<line x1="${n(x + 18)}" y1="${n(y + 15)}" x2="${n(x + 21)}" y2="${n(y + 18)}" stroke="${SLATE}" stroke-width="1.4" stroke-linecap="round"/>`
      + rect(x + 28, y + 10, 40, 4, 2, LINE);
  },
  /** Recorded sales call: an audio waveform with a blue stretch. */
  waveform(cx, cy) {
    const hs = [8, 16, 26, 14, 30, 20, 10, 22, 12, 6];
    return hs.map((h, i) => rect(cx - 38 + i * 8, cy - h / 2, 4, h, 2, i === 4 || i === 5 ? BLUE : MID)).join("");
  },
  /** One person working alone, with the one page they ship. */
  solo(cx, cy) {
    return person(cx - 18, cy - 6, SLATE) + rect(cx + 2, cy - 22, 30, 38, 3, "#fff", LINE)
      + rect(cx + 8, cy - 15, 14, 3, 2, MID) + [18, 16, 18, 12].map((w, i) => rect(cx + 8, cy - 8 + i * 6, w, 2.5, 1.25, LINE)).join("");
  },
  /** A team on the account: three people, the lead in blue. */
  team(cx, cy) {
    return person(cx - 24, cy + 2, MID) + person(cx + 24, cy + 2, MID) + person(cx, cy - 4, BLUE, 1.15);
  },
  /** A full-time hire: an ID badge plus a salary tag. */
  hire(cx, cy) {
    const x = cx - 34, y = cy - 22;
    let s = rect(x, y, 56, 40, 4, "#fff", LINE);
    s += rect(x + 22, y - 5, 12, 7, 2, MID);
    s += `<circle cx="${n(x + 15)}" cy="${n(y + 15)}" r="5" fill="${MID}"/>` + rect(x + 7, y + 23, 16, 9, 4.5, MID);
    s += rect(x + 29, y + 13, 20, 3, 1.5, LINE) + rect(x + 29, y + 20, 16, 3, 1.5, LINE) + rect(x + 29, y + 27, 18, 3, 1.5, LINE);
    s += `<circle cx="${n(cx + 28)}" cy="${n(cy + 16)}" r="10" fill="#fff" stroke="${SLATE}" stroke-width="1.2"/>`;
    s += text(cx + 28, cy + 20, "$", { size: 11, weight: 500, fill: SLATE, anchor: "middle" });
    return s;
  },
  /** A monthly retainer: a calendar month with one blue day. */
  retainer(cx, cy) {
    const x = cx - 32, y = cy - 26;
    let s = rect(x, y, 64, 52, 4, "#fff", LINE) + rect(x, y, 64, 12, 4, SOFT) + rect(x, y + 8, 64, 4, 0, SOFT);
    s += rect(x + 14, y - 3, 3, 7, 1.5, SLATE) + rect(x + 47, y - 3, 3, 7, 1.5, SLATE);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      const blue = r === 0 && c === 0;
      s += rect(x + 6 + c * 11.2, y + 17 + r * 10.5, 7, 7, 1.5, blue ? BLUE : r === 2 && c > 2 ? SOFT : LINE);
    }
    return s;
  },
  /** An agency: a small office building. */
  agency(cx, cy) {
    const x = cx - 22, y = cy - 26;
    let s = rect(x, y, 44, 52, 3, "#fff", LINE);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) s += rect(x + 7 + c * 11, y + 7 + r * 11, 8, 7, 1.5, SOFT);
    s += rect(cx - 5, y + 40, 10, 12, 1.5, MID);
    return s;
  },
  /** A generic article. */
  article(cx, cy) {
    const x = cx - 24, y = cy - 28;
    return rect(x, y, 48, 56, 4, "#fff", LINE) + rect(x + 8, y + 9, 24, 4, 2, MID)
      + [32, 28, 32, 22, 30].map((w, i) => rect(x + 8, y + 19 + i * 6.5, w, 3, 1.5, LINE)).join("");
  },
};

function person(cx, cy, fill, scale = 1) {
  const r = 6.5 * scale, bw = 22 * scale, bh = 11 * scale;
  return `<circle cx="${n(cx)}" cy="${n(cy - 7 * scale)}" r="${n(r)}" fill="${fill}"/>` + rect(cx - bw / 2, cy + 2 * scale, bw, bh, bh / 2, fill);
}

/* ---------- card layouts ---------- */

/**
 * Two side-by-side panels with "vs" between them, as on every comparison card.
 * left/right: { name, sub, icon } where icon is a key of `icons`.
 */
export function compareThumb(left, right) {
  const side = (cx, { name, sub, icon }) => {
    let s = icons[icon] ? icons[icon](cx, 64) : "";
    s += text(cx, sub ? 124 : 132, fit(name, 14.5, 124, 500), { size: 14.5, weight: 500, anchor: "middle" });
    if (sub) s += text(cx, 144, fit(sub, 12, 124), { size: 12, fill: SLATE, anchor: "middle" });
    return s;
  };
  return wrap(
    rect(16, 16, 136, 148, 8, SOFT) + rect(168, 16, 136, 148, 8, SOFT)
    + side(84, left) + side(236, right)
    + `<circle cx="160" cy="90" r="13" fill="#fff" stroke="${LINE}"/>` + text(160, 94, "vs", { size: 10, fill: SLATE, anchor: "middle", mono: true }),
  );
}

/**
 * A titled list of options, one row each with an icon, as on the roundup cards.
 * rows: [{ label, icon }] (3 or 4). The first row can be marked with `accent: true`.
 */
export function listThumb(title, rows, { note = "" } = {}) {
  const list = rows.slice(0, 4);
  const gap = list.length === 4 ? 30 : 38;
  const h = list.length === 4 ? 24 : 32;
  let s = text(24, 34, fit(title, 14, note ? 180 : 272, 500), { size: 14, weight: 500 });
  if (note) {
    const w = textWidth(note, 10) + 16;
    s += rect(296 - w, 21, w, 18, 9, "#fff", BLUE) + text(296 - w / 2, 33.5, note, { size: 10, fill: BLUE, anchor: "middle", mono: true });
  }
  list.forEach((row, i) => {
    const y = (list.length === 4 ? 48 : 52) + i * gap;
    s += rect(24, y, 272, h, 6, SOFT);
    s += miniIcon(row.icon, 42, y + h / 2, row.accent);
    s += text(60, y + h / 2 + 4, fit(row.label, 12, 120, row.accent ? 500 : 400), { size: 12, weight: row.accent ? 500 : 400, fill: row.accent ? INK : SLATE });
    s += rect(196, y + h / 2 - 2, 52 + ((i * 17) % 30), 4, 2, LINE);
  });
  return wrap(s);
}

/** 14px glyphs for list rows. */
function miniIcon(kind, cx, cy, accent) {
  const c = accent ? BLUE : SLATE;
  const box = (x, y, w, h) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="1.5" fill="none" stroke="${c}" stroke-width="1.2"/>`;
  switch (kind) {
    case "agency":
      return box(cx - 5, cy - 7, 10, 14) + `<line x1="${n(cx - 2)}" y1="${n(cy - 3)}" x2="${n(cx + 2)}" y2="${n(cy - 3)}" stroke="${c}" stroke-width="1.2"/><line x1="${n(cx - 2)}" y1="${n(cy + 1)}" x2="${n(cx + 2)}" y2="${n(cy + 1)}" stroke="${c}" stroke-width="1.2"/>`;
    case "software":
      return box(cx - 7, cy - 5.5, 14, 11) + `<line x1="${n(cx - 7)}" y1="${n(cy - 2)}" x2="${n(cx + 7)}" y2="${n(cy - 2)}" stroke="${c}" stroke-width="1.2"/>`;
    case "person":
      return `<circle cx="${n(cx)}" cy="${n(cy - 3)}" r="3" fill="none" stroke="${c}" stroke-width="1.2"/><path d="M${n(cx - 5.5)} ${n(cy + 6)}a5.5 4.5 0 0 1 11 0" fill="none" stroke="${c}" stroke-width="1.2"/>`;
    default:
      return `<circle cx="${n(cx)}" cy="${n(cy)}" r="4" fill="${accent ? BLUE : "none"}" stroke="${c}" stroke-width="1.2"/>`;
  }
}

/** Bars rising left to right, Bloom's in blue: for pieces about prices or costs. */
export function barsThumb(title) {
  const hs = [21, 26, 26, 40, 52, 60, 86, 86];
  let s = text(24, 34, fit(title, 14, 272, 500), { size: 14, weight: 500 });
  hs.forEach((h, i) => (s += rect(33.5 + i * 33, 146 - h, 22, h, 3, i === 0 ? BLUE : "#D5D8E2")));
  s += `<line x1="24" y1="146.5" x2="296" y2="146.5" stroke="${LINE}"/>`;
  s += text(24, 164, "Low", { size: 11, fill: SLATE, mono: true }) + text(296, 164, "High", { size: 11, fill: SLATE, anchor: "end", mono: true });
  return wrap(s);
}

/** Numbered steps: for how-to pieces and playbooks. */
export function stepsThumb(title) {
  let s = text(24, 34, fit(title, 14, 272, 500), { size: 14, weight: 500 });
  [0, 1, 2].forEach((i) => {
    const y = 50 + i * 38;
    s += rect(24, y, 272, 30, 6, SOFT);
    s += `<circle cx="42" cy="${y + 15}" r="8" fill="${i === 0 ? BLUE : "#fff"}" stroke="${i === 0 ? BLUE : MID}"/>`;
    s += text(42, y + 19, String(i + 1), { size: 10, fill: i === 0 ? "#fff" : SLATE, anchor: "middle", mono: true });
    s += rect(60, y + 10, [150, 120, 136][i], 4, 2, i === 0 ? MID : LINE) + rect(60, y + 18, [96, 110, 80][i], 3, 1.5, LINE);
  });
  return wrap(s);
}

/** A rising line with a blue end point: for case studies and results. */
export function resultThumb(title) {
  let s = text(24, 34, fit(title, 14, 272, 500), { size: 14, weight: 500 });
  [70, 100, 130].forEach((y) => (s += `<line x1="24" y1="${y}" x2="296" y2="${y}" stroke="${SOFT}"/>`));
  s += `<polyline points="24,140 70,132 116,128 162,110 208,96 254,74 290,58" fill="none" stroke="${MID}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  s += `<polyline points="208,96 254,74 290,58" fill="none" stroke="${BLUE}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  s += `<circle cx="290" cy="58" r="4" fill="${BLUE}"/>`;
  s += `<line x1="24" y1="146.5" x2="296" y2="146.5" stroke="${LINE}"/>` + text(24, 164, "Before", { size: 11, fill: SLATE, mono: true }) + text(296, 164, "After", { size: 11, fill: SLATE, anchor: "end", mono: true });
  return wrap(s);
}

/** A buyer's question, an AI answer and the cited site: the default for AEO pieces. */
export function answerThumb(question) {
  const q = fit(question, 12, 220);
  const w = Math.min(272, Math.max(120, textWidth(q, 12) + 28));
  let s = rect(296 - w, 20, w, 28, 14, SOFT) + text(296 - w + 14, 38, q, { size: 12 });
  s += text(24, 72, "AI answer", { size: 10, fill: SLATE, mono: true });
  s += [272, 256, 236].map((wd, i) => rect(24, 82 + i * 10, wd, 4, 2, LINE)).join("") + rect(24, 120, 200, 4, 2, LINE);
  s += rect(24, 138, 100, 24, 12, "#fff", BLUE) + text(74, 154, "yoursite.com", { size: 11, weight: 500, fill: BLUE, anchor: "middle" });
  return wrap(s);
}

/* ---------- picking a drawing for a board piece ---------- */

/** What the other side of a comparison is, guessed only from words in the title and summary. */
function otherSide(name, words) {
  const w = `${name} ${words}`.toLowerCase();
  if (/in-house|in house|hire|hiring|employee|full-time/.test(w)) return { icon: "hire", sub: "Salary plus tools" };
  if (/freelanc|solo|consultant|contractor/.test(w)) return { icon: "solo", sub: "One person" };
  if (/tracker|tracking|monitor/.test(w)) return { icon: "chart", sub: "Tracks visibility" };
  if (/software|platform|tool|\bapp\b|saas/.test(w)) return { icon: "dashboard", sub: "Software you run" };
  if (/agency|agencies|firm/.test(w)) return { icon: "agency", sub: "Agency" };
  return { icon: "article", sub: "" };
}

function shortTitle(h1) {
  return String(h1).split(/:\s/)[0].trim();
}

/**
 * The thumbnail for a board piece. Uses the board's format first, then words in the
 * title, and never makes up numbers: labels are the piece's own short title or a plain
 * description of the drawing.
 */
export function cardThumb({ h1 = "", format = "", description = "" }) {
  const head = shortTitle(h1);
  const words = `${h1} ${description}`;
  const vs = head.match(/^(.+?)\s+vs\.?\s+(.+)$/i);
  if (vs || format === "comparison") {
    let a = vs ? vs[1].trim() : "";
    let b = vs ? vs[2].trim() : "";
    if (/^bloom$/i.test(b) && !/^bloom$/i.test(a)) [a, b] = [b, a];
    const other = /^bloom$/i.test(a) ? b : a || "Other options";
    const otherName = other.replace(/^(hiring\s+)?an?\s+/i, "").replace(/^hiring\s+/i, "");
    return compareThumb({ name: otherName, ...otherSide(other, words) }, { name: "Bloom", sub: "Done for you", icon: "pages" });
  }
  const label = textWidth(head, 14, 500) <= 272 ? head : "";
  const lower = words.toLowerCase();
  if (format === "case-study" || /case study|results|how .+ (grew|got|won)/.test(lower)) return resultThumb(label || "Case study");
  if (/pric|cost|budget|\$\d/.test(lower)) return barsThumb(label || "Prices compared");
  if (/alternatives|best |top \d|options|compared|roundup/.test(lower)) {
    return listThumb(label || "Your options", [
      { label: "Agencies", icon: "agency" },
      { label: "Software", icon: "software" },
      { label: "In-house", icon: "person" },
    ]);
  }
  if (format === "playbook" || /how to|step|playbook|checklist|guide to/.test(lower)) return stepsThumb(label || "Step by step");
  const question = /\?\s*$/.test(head) ? head : "Who should we hire?";
  return answerThumb(question);
}

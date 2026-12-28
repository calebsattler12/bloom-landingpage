#!/usr/bin/env node
/**
 * Publish or take down a Knowledge hub article that came from Bloom's content board.
 *
 *   node scripts/publish-article.mjs <payload.json>
 *
 * The payload is the client_payload of a repository_dispatch event (see
 * .github/workflows/publish-from-board.yml):
 *
 *   { "action": "publish" | "unpublish",
 *     "slug": "how-to-pick-an-aeo-agency",        // becomes /knowledge/<slug>/
 *     "title": "How to Pick an AEO Agency",        // card title when the draft has no H1
 *     "format": "use-case" | "comparison" | "playbook" | "case-study",
 *     "board_id": "ce-012",                        // the board card this page came from
 *     "date": "2026-12-28",                        // publish date (YYYY-MM-DD)
 *     "description": "optional meta description",
 *     "markdown": "# Title\n\n...",                // or markdown_gz_b64 (gzip, base64)
 *   }
 *
 * What it changes:
 *   knowledge/<slug>/index.html   the article, in the same template as the hand-written ones
 *   knowledge/index.html          a card in Guides (or Comparisons for comparison pages)
 *   vercel.json                   the two trailing-slash 308 redirects every page needs
 *   llms.txt                      a line under "## Key pages"
 * Then run `npm run generate:sitemap`.
 *
 * Safety: board pages carry <meta name="bloom-board-id">. This script never overwrites
 * or removes a page without that tag, so hand-written articles can't be touched.
 * Taking a page down removes all of the above and adds a temporary redirect from the
 * old URL to /knowledge/ so links to it don't 404.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const ROOT = process.env.SITE_ROOT
  ? path.resolve(process.env.SITE_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://www.runbloom.ai";
const AUTHOR = "Caleb Sattler";
const AUTHOR_URL = "https://www.linkedin.com/in/caleb-sattler-357aa534b";
const BOOK_CALL = "https://calendar.app.google/zw5FN51UGRgyidLv7";
const MARKER = "bloom-board-id";
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function fail(message) {
  console.error(`publish-article: ${message}`);
  process.exit(1);
}

/* ---------- text helpers ---------- */

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Site rule: no em dashes anywhere on the site. */
function noEmDash(s) {
  return String(s ?? "")
    .replace(/\s*\u2014\s*/g, ", ")
    .replace(/\u2013/g, "-");
}

function headingId(text, used) {
  let id = String(text)
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/['\u2019]/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "section";
  let n = 2;
  const base = id;
  while (used.has(id)) id = `${base}-${n++}`;
  used.add(id);
  return id;
}

function safeHref(url) {
  const u = String(url || "").trim();
  if (/^https:\/\//i.test(u) || /^\/(?!\/)/.test(u) || /^#/.test(u) || /^mailto:/i.test(u)) return u;
  if (/^http:\/\//i.test(u)) return u;
  return "";
}

function inline(md) {
  const codes = [];
  let s = String(md).replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = esc(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, text, url) => {
    const href = safeHref(url.replace(/&amp;/g, "&"));
    if (!href) return text;
    const external = /^https?:\/\//i.test(href) && !href.startsWith(ORIGIN);
    return `<a href="${esc(href)}"${external ? ' target="_blank" rel="noopener"' : ""}>${text}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  s = s.replace(/(^|[^_\w])_([^_\s][^_]*)_(?![\w])/g, "$1<em>$2</em>");
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[Number(i)])}</code>`);
  return s;
}

function plain(md) {
  return String(md)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cells(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

function clip(text, max) {
  const t = plain(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > 60 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, "")}.`;
}

/* ---------- markdown to article body ---------- */

function renderBody(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const toc = [];
  const faqs = [];
  const used = new Set();
  let h1 = "";
  let lede = "";
  let para = [];
  let list = null;
  let section = "";
  let faqQ = "";
  let faqA = [];
  let hasCta = false;
  let tableN = 0;

  const flushFaq = () => {
    if (faqQ && faqA.length) faqs.push({ q: plain(faqQ), a: plain(faqA.join(" ")) });
    faqQ = "";
    faqA = [];
  };
  const flushPara = () => {
    if (!para.length) return;
    const text = para.join(" ").trim();
    para = [];
    if (!lede && !out.some((b) => b.startsWith("<h2"))) {
      lede = text;
      out.push(`<p class="article-lede">${inline(text)}</p>`);
      out.push("%%TOC%%");
      return;
    }
    out.push(`<p>${inline(text)}</p>`);
    if (faqQ) faqA.push(text);
  };
  const flushList = () => {
    if (!list) return;
    const cls = /^sources?$/i.test(section) ? ' class="article-sources"' : "";
    out.push(`<${list.type}${cls}>\n${list.items.map((i) => `      <li>${inline(i)}</li>`).join("\n")}\n    </${list.type}>`);
    if (faqQ) faqA.push(list.items.join(" "));
    list = null;
  };
  const flush = () => {
    flushPara();
    flushList();
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (h) {
      flush();
      const level = h[1].length;
      const text = h[2].trim();
      if (level === 1) {
        if (!h1) h1 = text;
        continue;
      }
      if (level === 2) {
        flushFaq();
        section = plain(text);
        if (/how bloom helps/i.test(section)) hasCta = true;
        const faq = /^(faq|faqs|frequently asked)/i.test(section);
        const id = faq && !used.has("faq") ? (used.add("faq"), "faq") : headingId(section, used);
        toc.push({ id, text: section });
        out.push(`<h2 id="${id}">${inline(text)}</h2>`);
        continue;
      }
      flushFaq();
      if (/^(faq|faqs|frequently asked)/i.test(section)) faqQ = text;
      out.push(`<h${level}>${inline(text)}</h${level}>`);
      continue;
    }
    const img = line.match(/^!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)$/);
    if (img) {
      flush();
      out.push(`<figure class="article-figure"><img src="${esc(img[2])}" alt="${esc(img[1])}" loading="lazy"></figure>`);
      continue;
    }
    if (line.startsWith("|") && i + 1 < lines.length && /^\|?\s*:?-{3,}/.test(lines[i + 1].trim())) {
      flush();
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(cells(lines[i]));
        i++;
      }
      i--;
      tableN++;
      const label = section ? `${section} table${tableN > 1 ? ` ${tableN}` : ""}` : `Table ${tableN}`;
      out.push(
        `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(label)}">\n      <table>\n        <thead>\n          <tr>\n${head
          .map((c) => `            <th scope="col">${inline(c)}</th>`)
          .join("\n")}\n          </tr>\n        </thead>\n        <tbody>\n${rows
          .map((r) => `          <tr>\n${head.map((_, k) => `            <td>${inline(r[k] ?? "")}</td>`).join("\n")}\n          </tr>`)
          .join("\n")}\n        </tbody>\n      </table>\n    </div>`
      );
      continue;
    }
    if (/^>\s?/.test(line)) {
      flush();
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quote.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      i--;
      out.push(`<blockquote><p>${inline(quote.join(" "))}</p></blockquote>`);
      continue;
    }
    const ul = line.match(/^[-*]\s+(.+)$/);
    const ol = line.match(/^\d+[.)]\s+(.+)$/);
    if (ul || ol) {
      flushPara();
      const type = ul ? "ul" : "ol";
      if (!list || list.type !== type) {
        flushList();
        list = { type, items: [] };
      }
      list.items.push((ul || ol)[1]);
      continue;
    }
    if (list && /^\s{2,}\S/.test(raw)) {
      list.items[list.items.length - 1] += ` ${line}`;
      continue;
    }
    flushList();
    para.push(line);
  }
  flush();
  flushFaq();

  return { h1, lede, toc, faqs, hasCta, blocks: out };
}

/* ---------- page template (matches knowledge/how-to-get-cited-in-chatgpt) ---------- */

function shortDate(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function ctaBlock() {
  return `<aside class="article-cta" aria-labelledby="bloom-help-title">
      <h2 id="bloom-help-title">How Bloom helps</h2>
      <p>Bloom is a full-service AEO agency for B2B companies, not a software tool you have to run. We pull the real questions buyers ask on your sales calls, turn each one into an answer-first page, fix the technical issues that keep AI crawlers out, and publish after you approve each piece. We also manage off-site listicle placements and community engagement, provide AI visibility insights, and keep the library current.</p>
      <p>Want to see which buyer questions AI search answers with your competitors? The free snapshot is sent by email. <a href="/snapshot/sample/">See a sample snapshot</a>.</p>
      <div class="section-cta">
        <a class="btn btn-primary" href="/snapshot/">Get your free snapshot</a>
        <a class="btn btn-secondary" href="${BOOK_CALL}" target="_blank" rel="noopener">Book a call</a>
      </div>
    </aside>`;
}

function renderPage(p) {
  const { slug, title, h1, description, date, boardId, body } = p;
  const url = `${ORIGIN}/knowledge/${slug}/`;
  const graph = [
    {
      "@type": "Article",
      headline: h1,
      ...(title !== h1 ? { alternativeHeadline: title } : {}),
      datePublished: date,
      dateModified: date,
      author: { "@type": "Person", name: AUTHOR, url: AUTHOR_URL },
      publisher: { "@type": "Organization", name: "Bloom AI LLC", logo: { "@type": "ImageObject", url: `${ORIGIN}/logo-mark.png` } },
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      description,
      url,
      image: `${ORIGIN}/og-share.jpg`,
    },
  ];
  if (body.faqs.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: body.faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  }
  const schema = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");

  const toc = [...body.toc];
  if (!body.hasCta) {
    const sourcesAt = toc.findIndex((t) => /^sources?$/i.test(t.text));
    const entry = { id: "bloom-help-title", text: "How Bloom helps" };
    if (sourcesAt >= 0) toc.splice(sourcesAt, 0, entry);
    else toc.push(entry);
  }
  const tocHtml = toc.length >= 3
    ? `<nav class="article-toc" aria-label="On this page">
      <p>On this page</p>
      <ol>
${toc.map((t) => `      <li><a href="#${t.id}">${esc(t.text)}</a></li>`).join("\n")}
      </ol>
    </nav>`
    : "";

  let blocks = body.blocks.map((b) => (b === "%%TOC%%" ? tocHtml : b));
  if (!blocks.includes(tocHtml) && tocHtml) blocks.unshift(tocHtml);
  if (!body.hasCta) {
    const sourcesAt = blocks.findIndex((b) => /^<h2 id="[^"]*">Sources?<\/h2>$/i.test(b));
    if (sourcesAt >= 0) blocks.splice(sourcesAt, 0, ctaBlock());
    else blocks.push(ctaBlock());
  }
  const bodyHtml = blocks.filter(Boolean).map((b) => `    ${b}`).join("\n\n");
  const shown = shortDate(date);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#FFFFFF">
<meta name="${MARKER}" content="${esc(boardId)}">
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-MHTDNN3G"></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-DXC609MWB7"></script>
<script src="/gtag-init.js"></script>
<script src="/warm-init.js" async></script>
<script>!function(key) {if (window.reb2b) return;window.reb2b = {loaded: true};var s = document.createElement("script");s.async = true;s.src = "https://ddwl4m2hdecbv.cloudfront.net/b/" + key + "/" + key + ".js.gz";document.getElementsByTagName("script")[0].parentNode.insertBefore(s, document.getElementsByTagName("script")[0]);}("1N5W0HJD13O5");</script>
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Bloom AI">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}/og-share.jpg">
<meta property="article:published_time" content="${date}">
<meta property="article:author" content="${AUTHOR}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${ORIGIN}/og-share.jpg">
<script type="application/ld+json">
${schema}
</script>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="preload" href="https://cdn.jsdelivr.net/fontsource/fonts/geist-sans@5.2.5/latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="https://cdn.jsdelivr.net/fontsource/fonts/geist-sans@5.2.5/latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/brand.css">
<link rel="stylesheet" href="/site.css">
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-MHTDNN3G" height="0" width="0" style="display:none;visibility:hidden" title="Google Tag Manager"></iframe></noscript>

<nav class="top" aria-label="Primary">
  <a href="/" aria-label="Bloom"><span class="wordmark" translate="no">bloom<span class="light" aria-hidden="true"></span></span></a>
  <div class="nav-actions">
    <a class="nav-page" href="/knowledge/">Knowledge hub</a>
    <a class="nav-page" href="${BOOK_CALL}" target="_blank" rel="noopener">Book a call</a>
    <a class="btn btn-primary btn-sm" href="/snapshot/"><span class="nav-cta-full">Get your free snapshot</span><span class="nav-cta-short">Free snapshot</span></a>
  </div>
</nav>

<main id="main">
<article class="article">
  <header class="article-header">
    <p class="kicker"><a href="/knowledge/">Knowledge hub</a></p>
    <h1>${inline(h1)}<span class="on-light" aria-hidden="true"></span></h1>
    <p class="article-meta"><time datetime="${date}">${shown}</time> · <a href="${AUTHOR_URL}" target="_blank" rel="noopener">@Caleb</a> | Updated <time datetime="${date}">${shown}</time></p>
  </header>

  <div class="article-body">
${bodyHtml}
  </div>
</article>
</main>

<footer class="site-footer">
  <div class="inner">
    <div class="foot-grid">
      <div>
        <a href="/" aria-label="Bloom"><span class="wordmark sm" translate="no">bloom<span class="light" aria-hidden="true"></span></span></a>
        <p style="margin:12px 0 0;color:var(--muted);font-size:14px;max-width:22em">AI visibility and inbound content for fractional and consulting firms.</p>
        <p style="margin:12px 0 0"><a class="mail" href="mailto:caleb@runbloom.ai">caleb@runbloom.ai</a></p>
      </div>
      <div class="foot-links">
        <a href="/">Home</a>
        <a href="/about/">About</a>
        <a href="/#fractional">For fractional marketing leaders</a>
        <a href="/case-studies/">Case studies</a>
        <a href="/knowledge/">Knowledge hub</a>
        <a href="/ai-info/">AI info</a>
        <a href="/privacy/">Privacy</a>
      </div>
      <div class="foot-links">
        <a href="/snapshot/">Get your free snapshot</a>
        <a href="${BOOK_CALL}" target="_blank" rel="noopener">Book a call</a>
        <a href="https://www.linkedin.com/company/bloom-ai-llc/" target="_blank" rel="noopener">LinkedIn</a>
      </div>
    </div>
    <p class="legal-line">© ${date.slice(0, 4)} Bloom AI LLC</p>
  </div>
</footer>
<script defer src="/attribution.js"></script>
<script defer src="/site.js"></script>
<script defer src="/book-call.js"></script>
<script defer src="/visitor-survey.js"></script>
<script src="/linkedin-insight.js"></script>
</body>
</html>
`;
}

/* ---------- hub card, redirects, llms.txt ---------- */

function thumb(label) {
  const words = String(label).split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 30 && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
    if (lines.length === 2) break;
  }
  if (cur && lines.length < 2) lines.push(cur);
  const text = lines
    .map((l, i) => `<text x="24" y="${40 + i * 20}" font-family="Geist, system-ui, sans-serif" font-size="14" font-weight="500" fill="#0B0B0F" text-anchor="start">${esc(l)}</text>`)
    .join("");
  const bars = [272, 256, 236, 200]
    .map((w, i) => `<rect x="24" y="${94 + i * 12}" width="${w}" height="4" rx="2" fill="#DDE0E8"/>`)
    .join("");
  return `<div class="kh-thumb" aria-hidden="true"><svg viewBox="0 0 320 180" width="320" height="180" focusable="false" aria-hidden="true">${text}<rect x="24" y="${lines.length > 1 ? 66 : 50}" width="48" height="5" rx="2" fill="#3355FF"/>${bars}</svg></div>`;
}

function hubCard({ slug, h1, date, description }) {
  return `        <a class="kh-card" href="/knowledge/${slug}/" data-reveal-item data-board-card="${slug}">
          ${thumb(h1)}
          <h3>${esc(h1)}</h3>
          <p class="kh-card-meta"><time datetime="${date}">${shortDate(date)}</time> by ${AUTHOR}</p>
          <p>${esc(description)}</p>
          <span class="kh-card-cta">Read article</span>
        </a>`;
}

function removeHubCard(hub, slug) {
  const re = new RegExp(`\\n?[ \\t]*<a class="kh-card" href="/knowledge/${slug}/"[\\s\\S]*?</a>`, "g");
  return hub.replace(re, "");
}

function addHubCard(hub, card, format) {
  const sectionId = format === "comparison" ? "kh-compare" : "kh-guides";
  const at = hub.indexOf(`id="${sectionId}"`);
  if (at < 0) fail(`knowledge/index.html has no ${sectionId} section`);
  const sectionEnd = hub.indexOf("</section>", at);
  const gridClose = hub.lastIndexOf("</div>", hub.lastIndexOf("</div>", sectionEnd) - 1);
  if (gridClose < at) fail(`could not find the card grid in ${sectionId}`);
  return `${hub.slice(0, gridClose).replace(/\s*$/, "")}\n${card}\n      ${hub.slice(gridClose)}`;
}

function updateRedirects(slug, mode) {
  const file = path.join(ROOT, "vercel.json");
  const text = readFileSync(file, "utf8");
  const config = JSON.parse(text);
  const page = `/knowledge/${slug}/`;
  const ours = new Set([`/knowledge/${slug}`, `/knowledge/${slug}/index.html`, page]);
  const added = mode === "publish"
    ? [
        { source: `/knowledge/${slug}`, destination: page, permanent: true },
        { source: `/knowledge/${slug}/index.html`, destination: page, permanent: true },
      ]
    : [
        // Temporary (307), so the URL can come back later without browsers caching the move.
        { source: `/knowledge/${slug}`, destination: "/knowledge/", permanent: false },
        { source: page, destination: "/knowledge/", permanent: false },
      ];
  const oneLine = (obj) => `{ ${Object.entries(obj).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(", ")} }`;

  // Edit the file as text so its hand-kept layout (one redirect per line, blank-line groups) stays the same.
  const lines = text.split("\n").filter((line) => {
    const m = line.match(/^\s*\{\s*"source":\s*"([^"]*)"/);
    return !(m && ours.has(m[1]));
  });
  let last = -1;
  lines.forEach((line, i) => {
    if (/^\s*\{\s*"source":/.test(line)) last = i;
  });
  let next;
  if (last >= 0) {
    lines[last] = lines[last].replace(/,?\s*$/, ",");
    lines.splice(last + 1, 0, ...added.map((r, i) => `    ${oneLine(r)}${i < added.length - 1 ? "," : ""}`));
    next = lines.join("\n");
  }
  try {
    const check = JSON.parse(next);
    const want = [...(config.redirects || []).filter((r) => !ours.has(r.source)), ...added];
    if (JSON.stringify(check.redirects) !== JSON.stringify(want)) throw new Error("mismatch");
  } catch {
    config.redirects = [...(config.redirects || []).filter((r) => !ours.has(r.source)), ...added];
    next = formatVercelConfig(config);
  }
  writeFileSync(file, next);
}

/** Fallback layout if the text edit can't be made: one redirect per line. */
function formatVercelConfig(config) {
  const oneLine = (obj) => `{ ${Object.entries(obj).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(", ")} }`;
  const parts = Object.entries(config).map(([key, value]) =>
    key === "redirects" && Array.isArray(value)
      ? `  "redirects": [\n${value.map((r) => `    ${oneLine(r)}`).join(",\n")}\n  ]`
      : `  ${JSON.stringify(key)}: ${JSON.stringify(value, null, 2).replace(/\n/g, "\n  ")}`
  );
  return `{\n${parts.join(",\n")}\n}\n`;
}

function updateLlms(slug, mode) {
  const file = path.join(ROOT, "llms.txt");
  const url = `${ORIGIN}/knowledge/${slug}/`;
  let lines = readFileSync(file, "utf8").split("\n");
  lines = lines.filter((l) => l.trim() !== `- ${url}`);
  if (mode === "publish") {
    let last = -1;
    lines.forEach((l, i) => {
      if (l.startsWith(`- ${ORIGIN}/knowledge/`)) last = i;
    });
    if (last < 0) fail("llms.txt has no Knowledge hub lines to add after");
    lines.splice(last + 1, 0, `- ${url}`);
  }
  writeFileSync(file, lines.join("\n"));
}

/* ---------- main ---------- */

function readPayload(file) {
  let p;
  try {
    p = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    fail(`can't read payload ${file}: ${error.message}`);
  }
  if (p && typeof p.client_payload === "object") p = p.client_payload;
  if (p.markdown_gz_b64 && !p.markdown) {
    p.markdown = gunzipSync(Buffer.from(String(p.markdown_gz_b64), "base64")).toString("utf8");
  }
  return p;
}

function boardIdOf(file) {
  if (!existsSync(file)) return null;
  const m = readFileSync(file, "utf8").match(new RegExp(`<meta name="${MARKER}" content="([^"]*)">`));
  return m ? m[1] : "";
}

function main() {
  const file = process.argv[2];
  if (!file) fail("usage: node scripts/publish-article.mjs <payload.json>");
  const p = readPayload(file);
  const action = String(p.action || "publish");
  const slug = String(p.slug || "");
  const boardId = String(p.board_id || "").trim();
  if (!SLUG_RE.test(slug) || slug.length < 3 || slug.length > 80) fail(`bad slug "${slug}"`);
  if (!boardId) fail("board_id is required");
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(boardId)) fail(`bad board_id "${boardId}"`);

  const dir = path.join(ROOT, "knowledge", slug);
  const pageFile = path.join(dir, "index.html");
  const existing = boardIdOf(pageFile);
  if (existing === "") fail(`knowledge/${slug}/ is a hand-written page. Board publishing never changes it.`);
  if (existing && existing !== boardId) fail(`knowledge/${slug}/ belongs to board card ${existing}, not ${boardId}.`);

  const hubFile = path.join(ROOT, "knowledge", "index.html");
  let hub = readFileSync(hubFile, "utf8");
  hub = removeHubCard(hub, slug);

  if (action === "unpublish") {
    if (existing === null) console.log(`knowledge/${slug}/ is already gone. Cleaning up links.`);
    rmSync(dir, { recursive: true, force: true });
    writeFileSync(hubFile, hub);
    updateRedirects(slug, "unpublish");
    updateLlms(slug, "unpublish");
    console.log(`Took down /knowledge/${slug}/`);
    return;
  }
  if (action !== "publish") fail(`unknown action "${action}"`);

  const markdown = noEmDash(String(p.markdown || "").replace(/^\uFEFF/, "").replace(/^---[\s\S]*?\n---\s*/, "").trim());
  if (markdown.length < 200) fail("the draft is empty or too short to publish");
  const body = renderBody(markdown);
  const h1 = noEmDash(body.h1 || String(p.title || "").trim());
  if (!h1) fail("the draft has no title");
  const title = noEmDash(String(p.page_title || "").trim()) || h1;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || "")) ? p.date : new Date().toISOString().slice(0, 10);
  const description = clip(noEmDash(p.description || body.lede || "").replace(/^\s*(\*\*)?(short answer|tl;?dr|in short)\s*:?\s*(\*\*)?\s*:?\s*/i, ""), 158);
  if (!description) fail("could not find a first paragraph for the meta description");

  mkdirSync(dir, { recursive: true });
  writeFileSync(pageFile, renderPage({ slug, title, h1, description, date, boardId, body }));
  writeFileSync(hubFile, addHubCard(hub, hubCard({ slug, h1, date, description: clip(description, 150) }), String(p.format || "")));
  updateRedirects(slug, "publish");
  updateLlms(slug, "publish");
  console.log(`Published /knowledge/${slug}/ (${h1})`);
}

main();

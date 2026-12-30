# Bloom Website — Context for Claude Code

This file is read automatically by Claude Code / Cursor agents so edits, SEO
work, and link fixes do not require re-deriving context every session.

## What this is

Marketing site for **Bloom** (Bloom AI LLC) at **runbloom.ai**. Static HTML,
no build step, plus Vercel functions for lead forms.

- `index.html` — public homepage (free snapshot hero + offer)
- `snapshot/index.html` — focused free snapshot landing (`/snapshot/`)
- `snapshot/sample/` — blurred sample free snapshot
- `privacy/index.html` — privacy policy
- `404.html` — branded not-found
- `ai-info/index.html` — structured AI crawler / assistant page (`/ai-info/`), Tally-style
- `knowledge/index.html` — Knowledge hub (`/knowledge/`)
- `knowledge/b2b-content-library/` — first published article; `/blog/b2b-content-library` 301s here
- `llms.txt` — plain-text summary for language models (points at `/ai-info/`)
- `api/snapshot.js` - free snapshot lead form (`POST /api/snapshot`)
- `api/loom-teardown.js` - Loom teardown lead form (`POST /api/loom-teardown`)
- `api/book-call.js` - book-a-call qualifier (`POST /api/book-call`)
- `visitor-survey.js` + `api/visitor-survey.js` - once-per-visitor pop-up survey (how they heard about Bloom, the AI question if an AI sent them, fractional firm / B2B SaaS / implementation partner, free snapshot offer to those three, which scrolls to the homepage snapshot form or opens `/snapshot/#form` with "How did you hear about us?" prefilled via sessionStorage `bloom_survey_prefill`, read in `snapshot-form.js`). Emails each answered survey to `NOTIFY_EMAIL`, sends GA4 events `survey_shown`, `survey_answer`, `survey_icp`, `survey_snapshot_click`, `survey_continue`, `survey_closed`. Loaded on the homepage, `/ai-info/`, `/about/`, `/case-studies/` and `/knowledge/*`; not on `/snapshot/`, `/thanks/`, `/privacy/` or 404. `?survey=1` forces it for testing and marks the email [Test].
- `api/_lib/send-lead.js` - shared Resend sender (underscore path is not a public route)
- `resources/*` — scaffolded articles, **noindex**, not in sitemap until filled
- `preview/index.html` — mirror of homepage; `/preview/` 301s to `/`
- `robots.txt` / `sitemap.xml` — discoverability; font lab and resources disallowed/noindex. Rebuild the sitemap with `npm run generate:sitemap` after a public page changes.
- `site.css` / `site.js` / `brand.css` — shared layout and brand
- `gtag-init.js` — shared GA4 init; configs `G-DXC609MWB7`. Pages also load GTM `GTM-MHTDNN3G`.
- `logos/clients/` — client marks + `manifest.js` for the logo row
- Nav/footer lockup: CSS wordmark `bloom` plus the always-on light (`brand.css`)
- `favicon.svg` — Bloom Blue glow mark
- Do not use the old contour rings, cream/lavender palette, Schibsted/Hanken,
  combined PNG lockup, or the tagline "INSIGHTS. LANDSCAPES. GROWTH."
- Old always-on / Mac mini / team roster pages are deleted and 301'd (see
  `TODOS.md` and `vercel.json`).

## Deployment

- Vercel project `bloom-landing`, repo `calebsattler12/bloom-landingpage`
- Push to `main` auto-deploys when Git is connected
- Domain `runbloom.ai`
- Lead forms email through Resend (`POST https://api.resend.com/emails` via plain fetch)
- Required env:
  - `RESEND_API_KEY` (Resend API key)
  - `NOTIFY_EMAIL=caleb@runbloom.ai` (recipient)
- Optional env:
  - `LEADS_FROM_EMAIL` (default `Bloom Forms <forms@runbloom.ai>`)
- Resend domain: verify `runbloom.ai` in Resend, then add the DNS records Resend
  shows (send subdomain + `resend._domainkey`) at GoDaddy. Those records do not
  replace the root SPF used by Google Workspace.
- Stubbed check: `npm run test:send-lead` (no live Resend calls)
- **Agent habit:** after finishing site edits, commit and push `main` without
  asking (see `.cursor/rules/auto-deploy-main.mdc`), unless the user says hold.

## Pages published from the content board

- Approving a piece on Bloom's content board (client-content-stack, Bloom client)
  sends a `repository_dispatch` here. `.github/workflows/publish-from-board.yml`
  runs `scripts/publish-article.mjs`, rebuilds the sitemap and pushes to `main`.
- It writes `knowledge/<slug>/index.html`, a card in the Knowledge hub (Guides, or
  Comparisons for comparison pages), the two trailing-slash redirects in
  `vercel.json`, and a line in `llms.txt`.
- Hub card thumbnails come from `scripts/thumbs.mjs` (comparison panels with icons, option lists, price bars, steps, results, AI answer). The publisher picks one from the board format and title; hand-written cards can call the same helpers so every card is fully drawn.
- Board pages carry `<meta name="bloom-board-id">`. The script never changes or
  removes a page without it, so hand-written articles are safe. Edit a board page
  by hand only if you also remove that tag (then the board can't touch it again).
- Taking a piece down from the board removes all of the above and adds a temporary
  redirect from the old URL to `/knowledge/`.

## Brand

- **Palette:** black/white first (ink `#0B0B0F`, white `#FFFFFF`, soft `#F4F5F8`, mist `#E4E7EE`, slate `#5E6272`); Bloom Blue `#3355FF` is accent only (links, marks, highlights). Glow edge `#FFB8E6` / halo `#A591FF` on the wordmark light.
- **Fonts:** Geist (UI and headings), Geist Mono (labels)
- **Logo:** `bloom` wordmark plus glowing light
- **Architecture:** Coa-style homepage: centered hero + product dashboard stage, pillar strip, then problem/proof/pricing/FAQ
- **Hero:** Be the answer AI gives when buyers ask who to hire ("the answer AI gives" in the blue highlight mark)
- **Primary CTA:** black button → Get your free snapshot (`#snapshot` or `/snapshot/`)
- **Secondary CTA:** text link Book a call → https://calendar.app.google/oLraWPKZUFHqQXt18
- **Public email:** caleb@runbloom.ai (only address allowed on the public site / committed front-end)
- **Social:** LinkedIn https://www.linkedin.com/company/bloom-ai-llc/
- Prefer **agent** in supporting copy. Never **bot**.

## Positioning (locked)

**Thesis:** Bloom is a full-service AEO agency for B2B businesses. On the
client's site: technical health and pages built from the client's own source
material, such as sales-call questions, brand voice and GTM info. Clients work
with Bloom through a custom client board built by Bloom, where they review
drafts and always see what's being done and what's working or not. Off the site: find the listicles, review sites,
directories and threads AI cites for buyer questions, and get the client
listed. Across both: visibility reporting in ChatGPT, Claude, Gemini, Google
AI Overviews and Perplexity. The Figma pitch template
(`Bloom-pitch-template--AI-search-plan`) should tell the same story.

**Audience (Dec 26, 2026):** fractional leadership and consulting firms of
about 11 to 50 people, and the fractional marketing leaders who run their
marketing. The homepage, `/ai-info/` and `llms.txt` say this; keep them in step.

**Lead magnet:** Free snapshot (website URL + email; optional competitors).
No call recordings required for the snapshot.

**Fallback:** Free 15-minute Loom teardown (quieter than the snapshot).

**Do not lead with:** Mac mini, always-on marketing roster / Orchestrator /
director seats, or “no token charges.”

## Voice

Follow `brand-voice.md`: zero em dashes; no "it's not X, it's Y"; banned AI
diction; no fabricated proof.

## Public pricing (locked)

- Starter: $2,485/mo · question-based articles · playbooks · comparison pages · AI information page · case studies
- Growth: $4,950/mo · everything in Starter, plus · 2x Starter's volume · lead magnets · visitor identification · off-site listicle ranking
- Scale: $9,885/mo · everything in Growth, plus · unlimited content volume · LinkedIn posts · G2 review management · X and Reddit footprint management · YouTube explainer videos · other custom agents
- No implementation fee

## Editing

- Prefer targeted edits unless repositioning the whole narrative
- After homepage edits, keep `preview/index.html` in sync with `index.html`
- See `TODOS.md` for placeholders and deleted URL redirects

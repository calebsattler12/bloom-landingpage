# Bloom Website

Marketing site for Bloom at [runbloom.ai](https://runbloom.ai).

## Positioning

Bloom puts always-on marketing employees on a Mac mini you own. See `CLAUDE.md`
and `brand-voice.md` for locked framing and craft rules.

## Files

- `index.html` — public marketing site
- `pitch-deck.html` — sales deck (keyboard nav)
- `90-day-timeline.html` / `90-day-example.html` — example 90-day team build
- `linkedin-content.md` — paste-ready LinkedIn drafts (manual post only)
- `brand-voice.md` — voice rules for marketing copy
- `logo-mark.png` — lavender bloom wordmark (source of truth)
- `logo-mark.png` / `favicon.png` — raster mark
- `CLAUDE.md` — agent context
- `SEO-NOTES.md` — SEO/AEO tracking stub

## Local preview

- `/Users/caleb.sattler/bloom-landingpage/index.html`
- `/Users/caleb.sattler/bloom-landingpage/pitch-deck.html`
- `/Users/caleb.sattler/bloom-landingpage/90-day-timeline.html`

## Lead forms

`/api/snapshot`, `/api/loom-teardown`, and `/api/book-call` send notify email
through Resend (shared helper `api/_lib/send-lead.js`).

Vercel env:

- `RESEND_API_KEY` (required)
- `NOTIFY_EMAIL` (required; production uses `caleb@runbloom.ai`)
- `LEADS_FROM_EMAIL` (optional; default `Bloom Forms <forms@runbloom.ai>`)

Verify `runbloom.ai` in Resend and add Resend's DNS records (send subdomain and
`resend._domainkey`) at GoDaddy. Those do not replace the root SPF used by
Google Workspace.

Stubbed check (no live API calls): `npm run test:send-lead`

## Deploy

Push to `main` on `calebsattler12/bloom-landingpage`. Vercel project
`bloom-landing` auto-deploys when Git is connected.

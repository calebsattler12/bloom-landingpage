# Bloom site rebuild — TODOS and redirects

## Owner actions required

1. **Lead form email (Resend)** on the `bloom-landing` Vercel project:
   - Set `RESEND_API_KEY` (required).
   - Keep `NOTIFY_EMAIL=caleb@runbloom.ai` (required recipient).
   - Optional: `LEADS_FROM_EMAIL` (defaults to `Bloom Forms <forms@runbloom.ai>`).
   - In Resend, verify domain `runbloom.ai`. Add the DNS records Resend provides
     (send subdomain and `resend._domainkey`) at GoDaddy. Those records live on
     the send subdomain / DKIM host and do not change the root SPF used by
     Google Workspace.
   - Used by `/api/snapshot`, `/api/loom-teardown`, and `/api/book-call`.
2. ~~Confirm public pricing~~ Done: Starter $2,485 / Growth $4,950 / Scale $9,885.
3. Confirm case study: replace `TODO_CASE_STUDY` / `TODO_CASE_METRIC`.
4. Confirm chart data or keep “Example” labels (`TODO_CHART_DATA` if replacing sample-shaped charts).
5. Fill resource article `TODO_CONTENT` bodies and featured images, then remove `noindex` and add them to `sitemap.xml` / `llms.txt` / nav.
6. Optional legal review of Privacy / Terms (`TODO_LEGAL_REVIEW` if adding Terms).

## Canonical trailing-slash redirects

`vercel.json` uses `permanent: true` (Vercel responds 308), the same pattern as `/get-started.html` → `/snapshot/`.

Each directory index redirects its slashless path and its `/index.html` path to the trailing-slash canonical. That includes the noindex `/resources/` drafts. `/api/snapshot` and `/api/loom-teardown` are left alone: a global `trailingSlash: true` would 308 every extensionless path, including those form posts, before the function runs.

`npm run generate:sitemap` checks that every `index.html` directory still has those two permanent redirects.

## Deleted URLs → 301 targets

| Old URL | Redirect |
|---|---|
| `/get-started.html`, `/get-started` | `/snapshot/` |
| `/pitch-deck.html`, `/pitch-deck` | `/` |
| `/90-day-timeline.html`, `/90-day-timeline` | `/` |
| `/90-day-example.html`, `/90-day-example` | `/` |
| `/sitemap.html` | `/` |
| `/icp-findings-example.html`, `/icp-findings-example` | `/snapshot/` |
| `/win-loss-example.html`, `/win-loss-example` | `/snapshot/` |
| `/events-partnerships-example.html`, `/events-partnerships-example` | `/snapshot/` |
| `/teams`, `/teams/`, `/teams/*` | `/` |
| `/gsc`, `/gsc/`, `/gsc/*` | `/` |
| `/ga4`, `/ga4/`, `/ga4/*` | `/` |
| `/preview`, `/preview/`, `/blue-variation*` | `/` (existing) |

Masked ICP / win-loss / events samples were **deleted** (old offer framing). Sample free snapshot remains at `/snapshot/sample/`.

## Resource scaffolds (noindex, not in sitemap)

- `/resources/how-many-pages-does-a-20-person-b2b-company-need-to-show-up-in-ai-search/` — TODO_CONTENT
- `/resources/what-is-zero-click-search/` — TODO_CONTENT
- `/resources/are-keywords-still-important-to-improve-my-websites-seo/` — TODO_CONTENT
- `/resources/` index — TODO_CONTENT

## Client logos

Present in `/logos/clients/` (manifest-driven): Coa Wealth, Curant AI, RevBlack, Diversifi. Add more files and update `/logos/clients/manifest.js`.

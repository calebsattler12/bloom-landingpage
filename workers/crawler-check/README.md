# bloom-tools-api (crawler-check Worker)

Cloudflare Worker that powers `POST /v1/crawler-check` for the Bloom AI crawler-access checker and snapshot pre-check.

Runs on `*.calebsattler21.workers.dev` (no custom domain).

## Setup

1. Create two KV namespaces in the Cloudflare dashboard (production + preview), then replace every `REPLACE_WITH_KV_ID` in `wrangler.jsonc`.
2. Set the production secret:
   ```bash
   npx wrangler secret put TURNSTILE_SECRET
   ```
3. Preview already uses Cloudflare's always-pass Turnstile test secret as a `vars` entry.

## Deploy

```bash
cd workers/crawler-check
npm install
npx wrangler deploy --env preview
# production:
npx wrangler deploy
```

Preview URL shape: `https://bloom-tools-api-preview.calebsattler21.workers.dev`

## Bindings and secrets

| Name | Kind | Notes |
|---|---|---|
| `CRAWLER_CACHE` | KV | Positive TTL 1h, negative TTL 2m |
| `IP_RATE_LIMITER` | ratelimit | 10 / 60s per client IP |
| `DOMAIN_RATE_LIMITER` | ratelimit | 3 / 60s per checked hostname |
| `BYPASS_CACHE_LIMITER` | ratelimit | 2 / 60s forced refresh per IP |
| `TURNSTILE_SECRET` | secret (prod) / var (preview) | Siteverify secret |
| `ALLOW_VERCEL_PREVIEW_CORS` | var | `true` only on preview |

## Test

```bash
npm test
```

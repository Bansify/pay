# Setup

Everything runs on Cloudflare: one Worker (`pay`), one Pages project (`pay`) and one D1 database
(`payments`). No server to provision, no container to keep warm.

## 1. Prerequisites

| Item | Value used in production |
| --- | --- |
| Cloudflare account | Bansify (`53c7503cbecd6c548349980df2dc7b7f`) |
| Zone | `bansify.com` (`107ef6365cfe8f2034c60f56af1066f1`) |
| D1 database | `payments` (`83e2f480-33a9-4e76-825f-9f6096c1dd1c`) |
| Worker | `pay`, route `pay.bansify.com/api/*` |
| Pages project | `pay`, custom domain `pay.bansify.com` |
| Login | Bansify Accounts (`https://accounts.bansify.com`), shared `.bansify.com` cookies |
| Tooling | Node 20+, `wrangler` 4.x |

A Cloudflare API token needs `Account → Workers Scripts: Edit`, `Account → Cloudflare Pages: Edit`,
`Account → D1: Edit`, `Zone → DNS: Edit` and `Zone → Workers Routes: Edit`.

## 2. Create the database

```bash
npx wrangler d1 create payments
# copy the printed uuid into wrangler.toml -> [[d1_databases]] database_id
```

Apply the schema. `wrangler d1 execute` runs one statement at a time, so loop the file:

```bash
for stmt in $(awk 'BEGIN{RS=";"} !/^--/ {print}' migrations/0001_init.sql); do
  npx wrangler d1 execute payments --remote --command "$stmt"
done
for stmt in $(awk 'BEGIN{RS=";"} !/^--/ {print}' migrations/0002_orders.sql); do
  npx wrangler d1 execute payments --remote --command "$stmt"
done
for stmt in $(awk 'BEGIN{RS=";"} !/^--/ {print}' migrations/0003_unified_plus.sql); do
  npx wrangler d1 execute payments --remote --command "$stmt"
done
```

Verify:

```bash
npx wrangler d1 execute payments --remote --command "SELECT COUNT(*) FROM products"   # 3
```

## 3. Deploy the Worker

`wrangler.toml` already declares the route, the D1 binding and the public vars
(`ENVIRONMENT`, `AUTH_HUB_URL`, `APP_DOMAIN`). No build step is needed; Wrangler bundles the
TypeScript entry point.

```bash
npm install
npx tsc --noEmit          # type check
npx wrangler deploy
```

## 4. Deploy the Pages site

The frontend in `web/` is built with Vite + React into `dist/`. Either connect the repository in
the Cloudflare dashboard (build command `npm run build`, output directory `dist`) or use direct
upload:

```bash
npm run build
npx wrangler pages deploy dist --project-name pay
```

Then attach the domain: **Pages → pay → Custom domains → `pay.bansify.com`**.

The hostname carries both surfaces: the Worker route `pay.bansify.com/api/*` wins for API calls,
Pages serves everything else.

## 5. DNS

| Name | Type | Target | Proxy |
| --- | --- | --- | --- |
| `pay.bansify.com` | CNAME | `pay.pages.dev` (or the project's `<hash>.pay.pages.dev`) | Proxied |

A Worker-only hostname (before Pages exists) uses a proxied `AAAA 100::` record instead.

## 6. Secrets

Set these in **Workers → pay → Settings → Variables and Secrets** (never in the repository):

| Name | Kind | Purpose |
| --- | --- | --- |
| `PAY_INTERNAL_TOKEN` | secret | service-to-service reads of `/api/v1/entitlements/:userId` |
| `RAZORPAY_KEY_ID` | secret | Razorpay key id (`rzp_live_…` or `rzp_test_…`) |
| `RAZORPAY_KEY_SECRET` | secret | Razorpay key secret, used for Basic auth and checkout signatures |
| `RAZORPAY_WEBHOOK_SECRET` | secret | verifies `x-razorpay-signature` on the webhook |
| `PROVIDER` | plain var (optional) | `razorpay`; omit and the Worker infers it from the key pair. `mock` is honoured only when `ENVIRONMENT` is not `production`. |

```bash
npx wrangler secret put PAY_INTERNAL_TOKEN
npx wrangler secret put RAZORPAY_KEY_ID
npx wrangler secret put RAZORPAY_KEY_SECRET
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
```

Never commit keys, and never paste a key secret into a chat or an issue. `wrangler secret put` reads
the value from the terminal prompt.

Consumers (Drive, Accounts) hold the same `PAY_INTERNAL_TOKEN` and send it as `x-internal-token`.

## 7. Razorpay dashboard

1. **Account → API Keys → Generate key** (start in *Test mode*). Copy the key id and secret into the
   Worker secrets above. No card data touches Bansify: Checkout runs on Razorpay's page and we keep
   only `order_id` / `payment_id` / `subscription_id`.
2. **Account → Webhooks → Add webhook**
   * URL: `https://pay.bansify.com/api/v1/webhooks/razorpay`
   * Secret: the same value as `RAZORPAY_WEBHOOK_SECRET`
   * Active events: `payment.captured`, `payment.failed`
3. Keep **manual capture** off for the smoothest flow. If it is on, `/payments/verify` captures an
   `authorized` payment itself and the webhook settles the order afterwards.
4. Test mode: use Razorpay's test UPI/card numbers, then switch to live keys and re-check `/api/health`
   shows `"provider":"razorpay"` and `"razorpay":true`.

The webhook is authoritative. If the browser tab closes right after paying, Razorpay still calls the
webhook and the subscription activates on its own.

## 8. Verify

```bash
curl -s https://pay.bansify.com/api/health | jq
# { "ok": true, "provider": "razorpay", "database": { "bound": true, "products": 3 }, ... }

curl -s https://pay.bansify.com/api/v1/products | jq '.products[].code'
# "verified_badge", "drive_storage_100", "bansify_plus"

curl -s -o /dev/null -w '%{http_code}\n' https://pay.bansify.com/api/v1/me/subscriptions
# 401 without a Bansify session
```

Signed-in checks, from the browser on `https://pay.bansify.com`:

* `GET /api/v1/me/subscriptions` → `200` with your subscriptions
* `POST /api/v1/checkout` → `{"provider":"razorpay","checkout":{…}}`
* pay with a test method → return page shows the plan active and `/api/v1/me/payments` lists it

## 9. Local development

```bash
npx wrangler dev --local        # Worker on http://localhost:8787
npx wrangler d1 execute payments --local --command "SELECT 1"
```

`wrangler dev` uses a local copy of D1 seeded by applying both migrations with `--local`.
Set `PROVIDER=mock` locally so checkout works without Razorpay keys.

```bash
npm test    # miniflare: webhook signatures, replay safety, amount mismatch, mock settlement
```

The tests need a machine where `workerd` can reserve its address space (a normal desktop or CI).
On a very restricted container they fail before the first assertion with a TCMalloc `MmapAligned`
error; that is an environment limit, not a test failure.

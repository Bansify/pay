/**
 * Bansify Pay - billing and entitlement service.
 *
 * Endpoints
 *   GET  /api/health                        liveness + provider/config readiness
 *   GET  /api/v1/products                   public catalog (products + prices)
 *   GET  /api/v1/entitlements/:userId       service-to-service read (PAY_INTERNAL_TOKEN)
 *   GET  /api/v1/me/entitlements            user read (Bansify Accounts session)
 *   GET  /api/v1/me/subscriptions           user read
 *   GET  /api/v1/me/payments                user read (payment history)
 *   POST /api/v1/checkout                   create an order, return where to pay
 *   POST /api/v1/payments/verify            verify a Razorpay checkout signature, settle
 *   POST /api/v1/webhooks/razorpay          provider webhook (signed, idempotent)
 *   POST /api/v1/mock/pay                   test provider only: settle an order without money
 *
 * Money is an integer number of paise. No card data is stored: the real provider checkout happens
 * on the provider's own page and we keep only provider ids. Entitlements are granted only by a
 * verified signature or a verified webhook, never by the browser's return URL alone.
 */

export interface Env {
  DB: D1Database;
  ENVIRONMENT: string;
  AUTH_HUB_URL: string;
  APP_DOMAIN: string;
  /** `free` (early launch offer, ₹0 activation), `mock` (non-production test only), `razorpay`, or `disabled`. */
  PROVIDER?: string;
  PAY_INTERNAL_TOKEN?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
}

import { resolveSession } from './session';
import type { AccountsUser } from './session';

const RAZORPAY_API = 'https://api.razorpay.com/v1';
const FREE_OFFER_MAX_MONTHS = 3;

function durationMonths(interval: string, intervalCount = 1): number {
  const count = Math.max(1, Math.trunc(Number(intervalCount) || 1));
  if (interval === 'year') return count * 12;
  if (interval === 'month') return count;
  return 0;
}

function corsHeaders(request?: Request): Record<string, string> {
  const base: Record<string, string> = {
    'access-control-allow-headers': 'content-type, authorization, x-internal-token, x-bansify-authuser, x-gothwad-authuser',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-max-age': '600',
  };
  const origin = request?.headers.get('origin')?.trim() || '';
  if (origin && trustedBrowserOrigin(origin)) {
    return { ...base, 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', vary: 'origin' };
  }
  return { ...base, 'access-control-allow-origin': '*' };
}

/** Same first-party rule as the Accounts Worker: https, no port, bansify.com or a subdomain. */
function trustedBrowserOrigin(origin: string, appDomain = 'bansify.com'): boolean {
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    return host === appDomain || host.endsWith(`.${appDomain}`);
  } catch {
    return false;
  }
}

function json(
  data: unknown,
  status = 200,
  extra: Record<string, string | string[]> = {},
  request?: Request,
): Response {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...corsHeaders(request),
  });
  for (const [key, value] of Object.entries(extra)) {
    // Several Set-Cookie headers cannot be joined: each cookie needs its own header.
    if (Array.isArray(value)) value.forEach((entry) => headers.append(key, entry));
    else headers.set(key, value);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

const now = () => Date.now();

/** Which entitlement keys a product grants, and with what value. */
const ENTITLEMENTS_BY_CODE: Record<string, Array<{ key: string; value: unknown }>> = {
  bansify_plus: [
    { key: 'bansify.plus', value: true },
    { key: 'accounts.verified_badge', value: true },
    { key: 'drive.storage.extra_gb', value: 100 },
  ],
  verified_badge: [{ key: 'accounts.verified_badge', value: true }],
  drive_storage_100: [{ key: 'drive.storage.extra_gb', value: 100 }],
};

function providerOf(env: Env): string {
  return (env.PROVIDER ?? (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET ? 'razorpay' : env.ENVIRONMENT === 'production' ? 'disabled' : 'mock')).toLowerCase();
}

interface EntitlementRow {
  key: string;
  value_json: string;
  source: string;
  expires_at: number | null;
}

async function loadEntitlements(env: Env, userId: string): Promise<Record<string, unknown>> {
  const { results } = await env.DB.prepare(
    `SELECT key, value_json, source, expires_at FROM entitlements WHERE user_id = ?`,
  )
    .bind(userId)
    .all<EntitlementRow>();

  const out: Record<string, unknown> = {};
  const stamp = now();
  for (const row of results ?? []) {
    if (row.expires_at !== null && row.expires_at !== undefined && row.expires_at <= stamp) continue;
    try {
      out[row.key] = JSON.parse(row.value_json);
    } catch {
      // A malformed row must never break the whole response.
    }
  }
  return out;
}

async function loadSubscriptions(env: Env, userId: string): Promise<Array<Record<string, unknown>>> {
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.product_id, s.price_id, s.status, s.current_period_end, s.cancel_at_period_end,
            p.name AS product_name, p.code AS product_code
       FROM subscriptions s
       LEFT JOIN products p ON p.id = s.product_id
      WHERE s.user_id = ?
      ORDER BY s.created_at DESC`,
  )
    .bind(userId)
    .all<Record<string, unknown>>();

  return (results ?? []).map((row) => ({
    id: row.id,
    productId: row.product_id,
    productName: row.product_name ?? null,
    productCode: row.product_code ?? null,
    priceId: row.price_id,
    status: row.status,
    currentPeriodEnd: row.current_period_end,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
  }));
}

/**
 * Resolves the caller through Bansify Accounts. The Accounts response is the only source of
 * identity: a forwarded cookie or bearer token is never parsed or trusted locally.
 */
/** Resolve the caller, or hand back the 503 the route should return as-is. */
async function sessionOrResponse(
  request: Request,
  env: Env,
): Promise<{ user: AccountsUser | null; cookies: string[] } | Response> {
  const session = await resolveSession(request, env);
  // A broken Accounts is not a signed-out user.
  if (session.status === 'unavailable') return json({ error: 'auth_unavailable' }, 503, {}, request);
  return {
    user: session.status === 'ok' ? session.user : null,
    cookies: session.setCookies,
  };
}

async function currentUser(request: Request, env: Env): Promise<AccountsUser | null> {
  const authorization = request.headers.get('authorization');
  const cookie = request.headers.get('cookie');
  const authuser =
    request.headers.get('x-bansify-authuser') ?? request.headers.get('x-gothwad-authuser');
  if (!authorization && !cookie) return null;

  const upstream = await fetch(`${env.AUTH_HUB_URL}/api/auth/me`, {
    method: 'GET',
    headers: {
      accept: 'application/json',
      ...(authorization ? { authorization } : {}),
      ...(cookie ? { cookie } : {}),
      ...(authuser ? { 'x-bansify-authuser': authuser } : {}),
    },
  }).catch(() => null);

  if (!upstream || !upstream.ok) return null;
  const body = (await upstream.json().catch(() => null)) as
    | { user?: Record<string, unknown>; id?: string }
    | null;
  const user = body?.user ?? null;
  const id = user?.id ?? user?.userId ?? body?.id;
  if (typeof id !== 'string' || !id) return null;

  const first = typeof user?.first_name === 'string' ? user.first_name : '';
  const last = typeof user?.last_name === 'string' ? user.last_name : '';
  const username = typeof user?.username === 'string' ? user.username : '';
  return {
    id,
    email: typeof user?.email === 'string' && user.email ? user.email : undefined,
    name: [first, last].filter(Boolean).join(' ') || username || undefined,
  };
}

async function currentUserId(request: Request, env: Env): Promise<string | null> {
  return (await currentUser(request, env))?.id ?? null;
}

function internalAuthorised(request: Request, env: Env): boolean {
  if (!env.PAY_INTERNAL_TOKEN) return false;
  const presented =
    request.headers.get('x-internal-token') ??
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ??
    '';
  return timingSafeEqual(presented, env.PAY_INTERNAL_TOKEN);
}

/** Constant-time string comparison; length differences are a non-match without leaking position. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function orderId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return 'ord_' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface RazorpayResult {
  ok: boolean;
  status: number;
  data: Record<string, unknown> | null;
  error?: string;
}

/** Minimal Razorpay REST client. Never logs keys or response bodies containing them. */
async function razorpayRequest(
  env: Env,
  method: 'GET' | 'POST',
  path: string,
  body?: Record<string, unknown>,
): Promise<RazorpayResult> {
  const keyId = env.RAZORPAY_KEY_ID;
  const keySecret = env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return { ok: false, status: 0, data: null, error: 'not_configured' };

  const headers: Record<string, string> = {
    authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
    accept: 'application/json',
  };
  const init: RequestInit = { method, headers };
  if (body) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  const response = await fetch(`${RAZORPAY_API}${path}`, init).catch(() => null);
  if (!response) return { ok: false, status: 0, data: null, error: 'network_error' };

  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok) {
    const error = (data?.error as Record<string, unknown> | undefined) ?? {};
    const description = typeof error.description === 'string' ? error.description : 'provider_error';
    return { ok: false, status: response.status, data, error: description };
  }
  return { ok: true, status: response.status, data };
}

async function handleProducts(env: Env, request: Request): Promise<Response> {
  let results: Array<Record<string, unknown>> | undefined;
  try {
    ({ results } = await env.DB.prepare(
      `SELECT p.id, p.code, p.name, p.description, p.kind,
              pr.id AS price_id, pr.currency, pr.amount_paise, pr.interval, pr.interval_count
         FROM products p
         JOIN prices pr ON pr.product_id = p.id AND pr.active = 1
        WHERE p.active = 1
        ORDER BY p.kind, pr.amount_paise`,
    ).all<Record<string, unknown>>());
  } catch {
    ({ results } = await env.DB.prepare(
      `SELECT p.id, p.code, p.name, p.description, p.kind,
              pr.id AS price_id, pr.currency, pr.amount_paise, pr.interval
         FROM products p
         JOIN prices pr ON pr.product_id = p.id AND pr.active = 1
        WHERE p.active = 1
        ORDER BY p.kind, pr.amount_paise`,
    ).all<Record<string, unknown>>());
  }

  const products = new Map<string, Record<string, unknown>>();
  for (const row of results ?? []) {
    const id = String(row.id);
    if (!products.has(id)) {
      products.set(id, { id, code: row.code, name: row.name, description: row.description, kind: row.kind, prices: [] });
    }
    (products.get(id)!.prices as Array<Record<string, unknown>>).push({
      id: row.price_id,
      currency: row.currency,
      amountPaise: row.amount_paise,
      interval: row.interval,
      intervalCount: Math.max(1, Math.trunc(Number(row.interval_count ?? 1) || 1)),
    });
  }
  const provider = providerOf(env);
  const freeOffer = provider === 'free';
  return json(
    {
      products: [...products.values()],
      provider,
      freeOffer,
      ...(freeOffer ? { freeOfferMaxMonths: FREE_OFFER_MAX_MONTHS } : {}),
    },
    200,
    {},
    request,
  );
}

interface PriceRow {
  id: string;
  amount_paise: number;
  currency: string;
  interval: string;
  interval_count?: number;
  product_id: string;
  product_code: string;
  product_name: string;
}

async function loadPrice(env: Env, priceId: string, includeInactive = false): Promise<PriceRow | null> {
  try {
    return await env.DB.prepare(
      `SELECT pr.id, pr.amount_paise, pr.currency, pr.interval, pr.interval_count,
              p.id AS product_id, p.code AS product_code, p.name AS product_name
         FROM prices pr JOIN products p ON p.id = pr.product_id
        WHERE pr.id = ? AND (? = 1 OR (pr.active = 1 AND p.active = 1))`,
    )
      .bind(priceId, includeInactive ? 1 : 0)
      .first<PriceRow>();
  } catch {
    return env.DB.prepare(
      `SELECT pr.id, pr.amount_paise, pr.currency, pr.interval,
              p.id AS product_id, p.code AS product_code, p.name AS product_name
         FROM prices pr JOIN products p ON p.id = pr.product_id
        WHERE pr.id = ? AND (? = 1 OR (pr.active = 1 AND p.active = 1))`,
    )
      .bind(priceId, includeInactive ? 1 : 0)
      .first<PriceRow>();
  }
}

/** Adds `intervalCount` billing intervals to `from`, clamping month ends (Jan 31 -> Feb 28/29). */
function addInterval(from: number, interval: string, intervalCount = 1): number | null {
  if (interval === 'once') return null;
  const count = Math.max(1, Math.trunc(Number(intervalCount) || 1));
  const date = new Date(from);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  if (interval === 'month') date.setUTCMonth(date.getUTCMonth() + count);
  else if (interval === 'year') date.setUTCFullYear(date.getUTCFullYear() + count);
  else return null;
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.getTime();
}

function planDescription(interval: string, intervalCount = 1): string {
  if (interval === 'once') return 'One-time purchase';
  const count = Math.max(1, Math.trunc(Number(intervalCount) || 1));
  if (interval === 'year') return count === 1 ? 'Bansify 12-month plan' : `Bansify ${count}-year plan`;
  if (interval === 'month') return count === 1 ? 'Bansify 1-month plan' : `Bansify ${count}-month plan`;
  return 'Bansify plan';
}

/** Settles an order: records the payment, opens the subscription and grants entitlements. */
async function settleOrder(env: Env, order: Record<string, unknown>, provider: string, providerPaymentId: string) {
  const stamp = now();
  const price = await loadPrice(env, String(order.price_id), true);
  if (!price) throw new Error('price_missing');

  const grants = ENTITLEMENTS_BY_CODE[price.product_code] ?? [];
  // A renewal extends the subscription the user already has for this product instead of
  // multiplying active rows; a first purchase creates one derived from the order id.
  const existing = await env.DB.prepare(
    `SELECT id, current_period_end FROM subscriptions
      WHERE user_id = ? AND product_id = ? AND status = 'active'
      ORDER BY current_period_end DESC LIMIT 1`,
  )
    .bind(order.user_id, price.product_id)
    .first<{ id: string; current_period_end: number | null }>();
  const subId = existing?.id ?? 'sub_' + String(order.id).slice(4);
  const base = Math.max(stamp, Number(existing?.current_period_end ?? 0));
  const periodEnd = addInterval(base, price.interval, price.interval_count ?? 1);
  // Every statement runs in one D1 transaction. The order remains created until the
  // final statement, making retries and concurrent settlement attempts no-ops.
  const pending = `EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'created')`;
  const statements = [
    env.DB.prepare(`INSERT INTO payments (id, user_id, provider_payment_id, amount_paise, currency, status, created_at, raw_json)
      SELECT ?, ?, ?, ?, ?, 'captured', ?, ? WHERE ${pending}`)
      .bind('pay_' + providerPaymentId, order.user_id, providerPaymentId, order.amount_paise, order.currency,
        stamp, JSON.stringify({ provider, orderId: order.id }), order.id),
    env.DB.prepare(`INSERT INTO subscriptions (id, user_id, product_id, price_id, provider_subscription_id, status, current_period_end, cancel_at_period_end, created_at, updated_at)
      SELECT ?, ?, ?, ?, ?, 'active', ?, 0, ?, ? WHERE ${pending}
      ON CONFLICT(id) DO UPDATE SET price_id = excluded.price_id, status = 'active',
        provider_subscription_id = excluded.provider_subscription_id,
        current_period_end = excluded.current_period_end, cancel_at_period_end = 0,
        updated_at = excluded.updated_at`)
      .bind(subId, order.user_id, price.product_id, price.id, `${provider}:${providerPaymentId}`,
        periodEnd, stamp, stamp, order.id),
    ...grants.map((grant) => env.DB.prepare(`INSERT INTO entitlements (user_id, key, value_json, source, expires_at, updated_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE ${pending}
      ON CONFLICT(user_id, key) DO UPDATE SET value_json = excluded.value_json, source = excluded.source,
        expires_at = CASE WHEN entitlements.expires_at IS NULL OR excluded.expires_at IS NULL THEN NULL
          ELSE MAX(entitlements.expires_at, excluded.expires_at) END, updated_at = excluded.updated_at`)
      .bind(order.user_id, grant.key, JSON.stringify(grant.value), `order:${order.id}`, periodEnd, stamp, order.id)),
    env.DB.prepare(`INSERT INTO audit_log (id, actor, action, target, meta, created_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE ${pending}`)
      .bind('aud_' + providerPaymentId, `user:${order.user_id}`, 'order.paid', String(order.id),
        JSON.stringify({ provider, product: price.product_code, entitlements: grants.map((g) => g.key) }), stamp, order.id),
    env.DB.prepare(`UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'created'`).bind(stamp, order.id),
  ];
  const results = await env.DB.batch(statements);
  return { subscriptionId: subId, alreadyPaid: !results[results.length - 1].meta.changes };
}

async function loadOrder(env: Env, id: string): Promise<Record<string, unknown> | null> {
  return env.DB.prepare(`SELECT * FROM orders WHERE id = ?`).bind(id).first<Record<string, unknown>>();
}

async function createOrder(
  env: Env,
  order: { id: string; userId: string; price: PriceRow; provider: string; providerOrderId?: string | null },
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO orders (id, user_id, price_id, product_id, amount_paise, currency, status, provider, provider_order_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?, ?)`,
  )
    .bind(
      order.id, order.userId, order.price.id, order.price.product_id,
      order.price.amount_paise, order.price.currency, order.provider, order.providerOrderId ?? null, now(),
    )
    .run();
}

function orderSummary(id: string, price: PriceRow) {
  return {
    id,
    amountPaise: price.amount_paise,
    currency: price.currency,
    interval: price.interval,
    intervalCount: Math.max(1, Math.trunc(Number(price.interval_count ?? 1) || 1)),
    product: { id: price.product_id, name: price.product_name, code: price.product_code },
  };
}

/**
 * Verifies the browser-side Razorpay handshake:
 *   signature = HMAC_SHA256(`${razorpay_order_id}|${razorpay_payment_id}`, key_secret)
 * A valid signature only proves the pair came from Razorpay. The payment is then read back from
 * the API and the amount/order/currency must match our own order before any money is fulfilled.
 */
async function verifyRazorpayPayment(
  env: Env,
  order: Record<string, unknown>,
  paymentId: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const payment = await razorpayRequest(env, 'GET', `/payments/${encodeURIComponent(paymentId)}`);
  if (!payment.ok || !payment.data) {
    return { ok: false, status: 502, error: payment.error === 'not_configured' ? 'provider_not_configured' : 'provider_unreachable' };
  }

  const entity = payment.data;
  const status = String(entity.status ?? '');
  const providerOrderId = String(entity.order_id ?? '');
  const amount = Number(entity.amount ?? 0);
  const currency = String(entity.currency ?? '');

  if (providerOrderId !== String(order.provider_order_id ?? '')) return { ok: false, status: 409, error: 'order_mismatch' };
  if (currency !== String(order.currency ?? '')) return { ok: false, status: 409, error: 'currency_mismatch' };
  if (!Number.isFinite(amount) || amount !== Number(order.amount_paise ?? -1)) return { ok: false, status: 409, error: 'amount_mismatch' };

  if (status === 'captured') return { ok: true };
  if (status !== 'authorized') return { ok: false, status: 409, error: `payment_${status || 'unknown'}` };

  // Manual capture is enabled on some accounts; capture so the webhook can confirm it.
  const captured = await razorpayRequest(env, 'POST', `/payments/${encodeURIComponent(paymentId)}/capture`, {
    amount,
    currency,
  });
  if (!captured.ok) return { ok: false, status: 502, error: 'capture_failed' };
  return { ok: true };
}

interface RazorpayWebhookEntity {
  id?: string;
  status?: string;
  amount?: number;
  currency?: string;
  order_id?: string;
  notes?: Record<string, string>;
  error_description?: string;
}

async function handleRazorpayWebhook(request: Request, env: Env): Promise<Response> {
  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return json({ error: 'webhook_not_configured' }, 503, {}, request);

  const raw = await request.text();
  const signature = (request.headers.get('x-razorpay-signature') || '').trim();
  if (!signature || !timingSafeEqual(await hmacHex(secret, raw), signature.toLowerCase())) {
    return json({ error: 'invalid_signature' }, 400, {}, request);
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ error: 'invalid_json' }, 400, {}, request);
  }

  const type = typeof body.event === 'string' ? body.event : 'unknown';
  const eventId = (request.headers.get('x-razorpay-event-id') || '').trim() || `sha256:${await sha256Hex(raw)}`;
  const payload = (body.payload ?? {}) as Record<string, { entity?: RazorpayWebhookEntity } | undefined>;
  // `payment.captured` is the only event that proves money moved. `order.paid` also fires, but its
  // payload may carry the order (not the payment) entity, so it is recorded and not settled twice.
  const entity: RazorpayWebhookEntity = payload.payment?.entity ?? {};

  // Idempotency guard: the unique event id is inserted first, so a replay never settles twice.
  const inserted = await env.DB.prepare(
    `INSERT INTO webhook_events (id, provider, type, received_at) VALUES (?, 'razorpay', ?, ?) ON CONFLICT(id) DO NOTHING`,
  )
    .bind(eventId, type, now())
    .run();
  if (!inserted.meta.changes) {
    // A delivery that failed processing must be retryable; only a completed one is a duplicate.
    const previous = await env.DB.prepare(`SELECT error FROM webhook_events WHERE id = ?`)
      .bind(eventId)
      .first<{ error: string | null }>();
    if (!previous || previous.error === null) {
      return json({ ok: true, duplicate: true }, 200, {}, request);
    }
    await env.DB.prepare(`UPDATE webhook_events SET error = NULL, processed_at = NULL WHERE id = ?`)
      .bind(eventId)
      .run();
  }

  let error: string | null = null;
  let result: Record<string, unknown> = { ok: true, event: type };

  try {
    if (type === 'payment.captured') {
      if (entity.status && entity.status !== 'captured') {
        result = { ok: true, ignored: `status_${entity.status}` };
      } else {
        const noteOrderId = entity.notes?.orderId;
        let order = typeof noteOrderId === 'string' && noteOrderId ? await loadOrder(env, noteOrderId) : null;
        if (!order && entity.order_id) {
          order = await env.DB.prepare(`SELECT * FROM orders WHERE provider_order_id = ?`)
            .bind(entity.order_id)
            .first<Record<string, unknown>>();
        }
        if (!order) {
          result = { ok: true, ignored: 'unknown_order' };
        } else if (order.provider !== 'razorpay') {
          result = { ok: true, ignored: 'provider_mismatch' };
        } else if (Number(entity.amount ?? 0) !== Number(order.amount_paise ?? -1) ||
          String(entity.currency ?? '') !== String(order.currency ?? '')) {
          error = 'amount_or_currency_mismatch';
          result = { ok: false, error };
        } else {
          const paymentId = String(entity.id ?? '');
          if (!paymentId) throw new Error('payment_id_missing');
          const settled = await settleOrder(env, order, 'razorpay', paymentId);
          result = { ok: true, orderId: order.id, alreadyPaid: settled.alreadyPaid, subscriptionId: settled.subscriptionId };
        }
      }
    } else if (type === 'payment.failed') {
      const order = entity.order_id
        ? await env.DB.prepare(`SELECT id, status FROM orders WHERE provider_order_id = ?`)
            .bind(entity.order_id)
            .first<Record<string, unknown>>()
        : null;
      if (!order) {
        result = { ok: true, ignored: 'unknown_order' };
      } else {
        if (order.status === 'created') {
          await env.DB.prepare(`UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'created'`)
            .bind(order.id)
            .run();
        }
        result = { ok: true, orderId: order.id, marked: 'failed' };
      }
    } else {
      // Refunds, disputes and subscription events are recorded for operations and audited later.
      result = { ok: true, ignored: 'unhandled_event' };
    }
  } catch (cause) {
    error = cause instanceof Error ? cause.message : 'processing_failed';
    result = { ok: false, error };
  }

  await env.DB.prepare(`UPDATE webhook_events SET processed_at = ?, error = ? WHERE id = ?`)
    .bind(now(), error, eventId)
    .run()
    .catch(() => undefined);

  // Always 200 for a verified event: the provider must not retry an event we deliberately ignored.
  return json(result, error ? 500 : 200, {}, request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const provider = providerOf(env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });

    try {
      if (path === '/api/health' || path === '/health') {
        let probe: D1Result<{ n: number }> | null = null;
        try { if (env.DB) probe = await env.DB.prepare('SELECT COUNT(*) AS n FROM products').all<{ n: number }>(); } catch { /* unhealthy */ }
        return json({
          ok: Boolean(probe),
          service: 'bansify-pay',
          environment: env.ENVIRONMENT,
          provider,
          database: { bound: Boolean(env.DB), products: probe?.results?.[0]?.n ?? null },
          configured: {
            internalToken: Boolean(env.PAY_INTERNAL_TOKEN),
            authHub: Boolean(env.AUTH_HUB_URL),
            razorpay: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
            webhookSecret: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
          },
        }, probe ? 200 : 503, {}, request);
      }

      if (path === '/api/v1/products' && request.method === 'GET') {
        return await handleProducts(env, request);
      }

      if (path === '/api/v1/me' && request.method === 'GET') {
        const auth = await sessionOrResponse(request, env);
        if (auth instanceof Response) return auth;
        const user = auth.user;
        if (!user) return json({ error: 'unauthenticated' }, 401, { 'set-cookie': auth.cookies }, request);
        return json({ authenticated: true, user }, 200, { 'set-cookie': auth.cookies }, request);
      }

      const serviceMatch = path.match(/^\/api\/v1\/entitlements\/([\w.:-]+)$/);
      if (serviceMatch && request.method === 'GET') {
        if (!internalAuthorised(request, env)) return json({ error: 'forbidden' }, 403, {}, request);
        const userId = decodeURIComponent(serviceMatch[1]);
        return json({ userId, entitlements: await loadEntitlements(env, userId) }, 200, {}, request);
      }

      if (path === '/api/v1/me/entitlements' && request.method === 'GET') {
        const auth = await sessionOrResponse(request, env);
        if (auth instanceof Response) return auth;
        const userId = auth.user?.id ?? null;
        if (!userId) return json({ error: 'unauthenticated' }, 401, { 'set-cookie': auth.cookies }, request);
        return json({ userId, entitlements: await loadEntitlements(env, userId) }, 200, {}, request);
      }

      if (path === '/api/v1/me/subscriptions' && request.method === 'GET') {
        const auth = await sessionOrResponse(request, env);
        if (auth instanceof Response) return auth;
        const userId = auth.user?.id ?? null;
        if (!userId) return json({ error: 'unauthenticated' }, 401, { 'set-cookie': auth.cookies }, request);
        return json({ userId, subscriptions: await loadSubscriptions(env, userId) }, 200, {}, request);
      }

      if (path === '/api/v1/me/payments' && request.method === 'GET') {
        const auth = await sessionOrResponse(request, env);
        if (auth instanceof Response) return auth;
        const userId = auth.user?.id ?? null;
        if (!userId) return json({ error: 'unauthenticated' }, 401, { 'set-cookie': auth.cookies }, request);
        const { results } = await env.DB.prepare(
          `SELECT id, provider_payment_id, amount_paise, currency, status, created_at
             FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
        )
          .bind(userId)
          .all<Record<string, unknown>>();
        return json({
          userId,
          payments: (results ?? []).map((row) => ({
            id: row.id,
            providerPaymentId: row.provider_payment_id,
            amountPaise: row.amount_paise,
            currency: row.currency,
            status: row.status,
            createdAt: row.created_at,
          })),
        }, 200, {}, request);
      }

      if ((path === '/api/v1/checkout' || path === '/api/v1/mock/pay' || path === '/api/v1/payments/verify') &&
          request.method === 'POST' &&
          !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return json({ error: 'json_required' }, 415, {}, request);
      }

      if (path === '/api/v1/checkout' && request.method === 'POST') {
        const auth = await sessionOrResponse(request, env);
        if (auth instanceof Response) return auth;
        const user = auth.user;
        if (!user) return json({ error: 'unauthenticated' }, 401, { 'set-cookie': auth.cookies }, request);

        const body = (await request.json().catch(() => null)) as { priceId?: string } | null;
        const priceId = typeof body?.priceId === 'string' ? body.priceId.trim() : '';
        if (!priceId) return json({ error: 'price_required' }, 400, {}, request);

        const price = await loadPrice(env, priceId);
        if (!price) return json({ error: 'unknown_price' }, 404, {}, request);

        const id = orderId();

        if (provider === 'free') {
          const months = durationMonths(price.interval, price.interval_count ?? 1);
          if (months <= 0 || months > FREE_OFFER_MAX_MONTHS) {
            return json(
              {
                error: 'plan_not_in_free_offer',
                message: 'This plan is not part of the free launch offer yet. Please choose 1 or 3 months.',
              },
              403,
              {},
              request,
            );
          }

          const freePrice: PriceRow = { ...price, amount_paise: 0 };
          const active = await env.DB.prepare(
            `SELECT id, current_period_end FROM subscriptions
              WHERE user_id = ? AND product_id = ? AND status = 'active'
                AND (current_period_end IS NULL OR current_period_end > ?)
              ORDER BY current_period_end DESC LIMIT 1`,
          )
            .bind(user.id, price.product_id, now())
            .first<{ id: string; current_period_end: number | null }>();
          if (active) {
            return json({
              ok: true,
              provider: 'free',
              freeOffer: true,
              alreadyActive: true,
              subscriptionId: active.id,
              order: orderSummary(id, freePrice),
              entitlements: await loadEntitlements(env, user.id),
            }, 200, {}, request);
          }

          await createOrder(env, { id, userId: user.id, price: freePrice, provider: 'free' });
          const createdOrder = await loadOrder(env, id);
          if (!createdOrder) return json({ error: 'server_error' }, 500, {}, request);
          const paymentId = 'free_' + id.slice(4);
          const settled = await settleOrder(env, createdOrder, 'free', paymentId);
          return json({
            ok: true,
            provider: 'free',
            freeOffer: true,
            alreadyPaid: settled.alreadyPaid,
            paymentId,
            subscriptionId: settled.subscriptionId,
            order: orderSummary(id, freePrice),
            entitlements: await loadEntitlements(env, user.id),
          }, 200, {}, request);
        }

        if (provider === 'razorpay') {
          if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
            return json({ error: 'provider_not_configured' }, 503, {}, request);
          }
          const created = await razorpayRequest(env, 'POST', '/orders', {
            amount: price.amount_paise,
            currency: price.currency,
            receipt: id,
            notes: { orderId: id, productCode: price.product_code, userId: user.id },
          });
          if (!created.ok || !created.data || typeof created.data.id !== 'string') {
            return json({ error: 'provider_error', message: 'Could not start checkout. No money was taken.' }, 502, {}, request);
          }
          await createOrder(env, { id, userId: user.id, price, provider: 'razorpay', providerOrderId: created.data.id });
          return json({
            provider: 'razorpay',
            order: orderSummary(id, price),
            checkout: {
              keyId: env.RAZORPAY_KEY_ID,
              razorpayOrderId: created.data.id,
              amountPaise: price.amount_paise,
              currency: price.currency,
              name: price.product_name,
              description: planDescription(price.interval, price.interval_count ?? 1),
              prefill: { email: user.email ?? undefined, name: user.name ?? undefined },
              notes: { orderId: id, productCode: price.product_code },
            },
          }, 200, {}, request);
        }

        if (provider !== 'mock') {
          return json({ error: provider === 'disabled' ? 'provider_disabled' : 'provider_unavailable', provider }, 503, {}, request);
        }
        if (env.ENVIRONMENT === 'production') return json({ error: 'mock_disabled' }, 403, {}, request);

        await createOrder(env, { id, userId: user.id, price, provider: 'mock' });

        // Test provider: the user is sent to our own checkout page, which calls /api/v1/mock/pay.
        const q = new URLSearchParams({
          order: id,
          amount: String(price.amount_paise),
          interval: price.interval,
          intervalCount: String(Math.max(1, Math.trunc(Number(price.interval_count ?? 1) || 1))),
          name: price.product_name,
        });
        return json({
          provider: 'mock',
          order: orderSummary(id, price),
          checkoutUrl: `${new URL(request.url).origin}/#/pay?${q.toString()}`,
        }, 200, {}, request);
      }

      if (path === '/api/v1/payments/verify' && request.method === 'POST') {
        const auth = await sessionOrResponse(request, env);
        if (auth instanceof Response) return auth;
        const user = auth.user;
        if (!user) return json({ error: 'unauthenticated' }, 401, { 'set-cookie': auth.cookies }, request);
        if (!env.RAZORPAY_KEY_SECRET) return json({ error: 'provider_not_configured' }, 503, {}, request);

        const body = (await request.json().catch(() => null)) as
          | { orderId?: string; razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string }
          | null;
        const orderIdValue = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
        const razorpayOrderId = typeof body?.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
        const paymentId = typeof body?.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
        const signature = typeof body?.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';
        if (!orderIdValue || !razorpayOrderId || !paymentId || !signature) {
          return json({ error: 'bad_request' }, 400, {}, request);
        }

        const order = await loadOrder(env, orderIdValue);
        if (!order || order.user_id !== user.id) return json({ error: 'unknown_order' }, 404, {}, request);
        if (order.provider !== 'razorpay') return json({ error: 'provider_mismatch' }, 409, {}, request);
        if (order.status === 'paid') {
          return json({ ok: true, alreadyPaid: true, orderId: order.id, entitlements: await loadEntitlements(env, user.id) }, 200, {}, request);
        }
        if (order.status !== 'created') return json({ error: 'order_not_payable' }, 409, {}, request);

        if (String(order.provider_order_id ?? '') !== razorpayOrderId) return json({ error: 'order_mismatch' }, 409, {}, request);
        const expected = await hmacHex(env.RAZORPAY_KEY_SECRET, `${razorpayOrderId}|${paymentId}`);
        if (!timingSafeEqual(expected, signature.toLowerCase())) {
          return json({ error: 'signature_invalid' }, 400, {}, request);
        }

        const verified = await verifyRazorpayPayment(env, order, paymentId);
        if (!verified.ok) {
          // The webhook is authoritative and will settle the order once Razorpay confirms capture.
          return json({ error: verified.error, pending: true }, verified.status, {}, request);
        }

        const settled = await settleOrder(env, order, 'razorpay', paymentId);
        return json({
          ok: true,
          orderId: order.id,
          paymentId,
          alreadyPaid: settled.alreadyPaid,
          subscriptionId: settled.subscriptionId,
          entitlements: await loadEntitlements(env, user.id),
        }, 200, {}, request);
      }

      if (path === '/api/v1/webhooks/razorpay' && request.method === 'POST') {
        return await handleRazorpayWebhook(request, env);
      }

      if (path === '/api/v1/mock/pay' && request.method === 'POST') {
        if (provider !== 'mock' || env.ENVIRONMENT === 'production') return json({ error: 'mock_disabled' }, 403, {}, request);

        const body = (await request.json().catch(() => null)) as { orderId?: string } | null;
        const id = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
        if (!id) return json({ error: 'order_required' }, 400, {}, request);

        const order = await loadOrder(env, id);
        if (!order) return json({ error: 'unknown_order' }, 404, {}, request);

        // The owner of the order may settle it; the service token may settle anything (for tests).
        const asService = internalAuthorised(request, env);
        if (!asService) {
          const auth = await sessionOrResponse(request, env);
          if (auth instanceof Response) return auth;
          const userId = auth.user?.id ?? null;
          if (!userId) return json({ error: 'unauthenticated' }, 401, { 'set-cookie': auth.cookies }, request);
          if (userId !== order.user_id) return json({ error: 'forbidden' }, 403, {}, request);
        }

        if (order.status === 'paid') {
          return json({ ok: true, alreadyPaid: true, orderId: id, entitlements: await loadEntitlements(env, String(order.user_id)) }, 200, {}, request);
        }

        if (order.status !== 'created') return json({ error: 'order_not_payable' }, 409, {}, request);
        if (order.provider !== 'mock') return json({ error: 'provider_mismatch' }, 409, {}, request);

        const paymentId = 'mock_' + String(id).slice(4);
        const settled = await settleOrder(env, order, 'mock', paymentId);
        return json({
          ok: true,
          orderId: id,
          alreadyPaid: settled.alreadyPaid,
          paymentId,
          testMode: true,
          subscriptionId: settled.subscriptionId,
          entitlements: await loadEntitlements(env, String(order.user_id)),
          message: 'Test provider: no money moved.',
        }, 200, {}, request);
      }

      return json({ error: 'not_found' }, 404, {}, request);
    } catch {
      return json({ error: 'server_error' }, 500, {}, request);
    }
  },
};

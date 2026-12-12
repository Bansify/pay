import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHmac } from 'node:crypto';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

const WEBHOOK_SECRET = 'whsec_test_only';
let mf, db;
let bundle;

before(async () => {
  bundle = await build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', write: false, platform: 'browser' });
  mf = new Miniflare({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-11-01',
    d1Databases: ['DB'],
    bindings: {
      ENVIRONMENT: 'test',
      AUTH_HUB_URL: 'https://example.com',
      APP_DOMAIN: 'example.com',
      PAY_INTERNAL_TOKEN: 'secret',
      PROVIDER: 'razorpay',
      RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    },
  });
  db = await mf.getD1Database('DB');
  for (const file of ['migrations/0001_init.sql', 'migrations/0002_orders.sql']) {
    const sql = (await readFile(file, 'utf8')).replace(/^--.*$/gm, '');
    for (const statement of sql.split(';').map((s) => s.trim()).filter(Boolean)) await db.prepare(statement).run();
  }
});

after(async () => { if (mf) await mf.dispose(); });

const request = (path, options = {}) => mf.dispatchFetch('https://pay.example.com' + path, options);

async function razorpayOrder(id = 'ord_rzp1', providerOrderId = 'order_test1', status = 'created', amount = 9900) {
  await db.prepare(
    `INSERT INTO orders (id, user_id, price_id, product_id, amount_paise, currency, status, provider, provider_order_id, created_at)
     VALUES (?, 'u1', 'price_plus_m', 'prod_plus', ?, 'INR', ?, 'razorpay', ?, 0)`,
  ).bind(id, amount, status, providerOrderId).run();
}

function sign(raw, secret = WEBHOOK_SECRET) {
  return createHmac('sha256', secret).update(raw).digest('hex');
}

function capturedEvent({ orderId = 'ord_rzp1', providerOrderId = 'order_test1', paymentId = 'pay_test1', amount = 9900 } = {}) {
  return JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: paymentId,
          status: 'captured',
          amount,
          currency: 'INR',
          order_id: providerOrderId,
          notes: { orderId },
        },
      },
    },
  });
}

async function webhook(raw, { signature = sign(raw), eventId = 'evt_1' } = {}) {
  return request('/api/v1/webhooks/razorpay', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-razorpay-signature': signature, 'x-razorpay-event-id': eventId },
    body: raw,
  });
}

const count = async (sql, ...args) => (await db.prepare(sql).bind(...args).first()).n;

test('webhook rejects a bad signature and leaves the order untouched', async () => {
  await razorpayOrder('ord_bad', 'order_bad');
  const raw = capturedEvent({ orderId: 'ord_bad', providerOrderId: 'order_bad', paymentId: 'pay_bad' });
  const response = await webhook(raw, { signature: sign(raw, 'wrong_secret'), eventId: 'evt_bad' });
  assert.equal(response.status, 400);
  assert.equal((await db.prepare("SELECT status FROM orders WHERE id='ord_bad'").first()).status, 'created');
});

test('signed payment.captured settles once and is replay-safe', async () => {
  await razorpayOrder();
  const raw = capturedEvent();
  const first = await webhook(raw, { eventId: 'evt_capture_1' });
  assert.equal(first.status, 200);
  const body = await first.json();
  assert.equal(body.ok, true);
  assert.equal(body.orderId, 'ord_rzp1');

  assert.equal((await db.prepare("SELECT status FROM orders WHERE id='ord_rzp1'").first()).status, 'paid');
  assert.equal(await count('SELECT COUNT(*) AS n FROM payments'), 1);
  const sub = await db.prepare("SELECT * FROM subscriptions WHERE id='sub_rzp1'").first();
  assert.equal(sub.status, 'active');
  const ent = await db.prepare("SELECT * FROM entitlements WHERE user_id='u1' AND key='bansify.plus'").first();
  assert.equal(ent.expires_at, sub.current_period_end);

  // Same event id: the insert is a no-op and the duplicate is reported, nothing is written twice.
  const replay = await webhook(raw, { eventId: 'evt_capture_1' });
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).duplicate, true);
  assert.equal(await count('SELECT COUNT(*) AS n FROM payments'), 1);

  // Different event id, same payment: the order guard makes settlement a no-op.
  const second = await webhook(raw, { eventId: 'evt_capture_2' });
  assert.equal(second.status, 200);
  assert.equal((await second.json()).alreadyPaid, true);
  assert.equal(await count('SELECT COUNT(*) AS n FROM payments'), 1);
});

test('amount mismatch never grants an entitlement', async () => {
  await razorpayOrder('ord_amount', 'order_amount');
  const raw = capturedEvent({ orderId: 'ord_amount', providerOrderId: 'order_amount', paymentId: 'pay_amount', amount: 100 });
  const response = await webhook(raw, { eventId: 'evt_amount' });
  assert.equal(response.status, 500);
  assert.equal((await response.json()).error, 'amount_or_currency_mismatch');
  assert.equal((await db.prepare("SELECT status FROM orders WHERE id='ord_amount'").first()).status, 'created');
});

test('payment.failed marks a created order failed', async () => {
  await razorpayOrder('ord_failed', 'order_failed');
  const raw = JSON.stringify({
    event: 'payment.failed',
    payload: { payment: { entity: { id: 'pay_failed', status: 'failed', amount: 9900, currency: 'INR', order_id: 'order_failed' } } },
  });
  const response = await webhook(raw, { eventId: 'evt_failed' });
  assert.equal(response.status, 200);
  assert.equal((await db.prepare("SELECT status FROM orders WHERE id='ord_failed'").first()).status, 'failed');
});

test('unknown event types are recorded and acknowledged', async () => {
  const raw = JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_1' } } } });
  const response = await webhook(raw, { eventId: 'evt_refund' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ignored, 'unhandled_event');
  assert.equal(await count("SELECT COUNT(*) AS n FROM webhook_events WHERE id='evt_refund'"), 1);
});

test('checkout and verification fail closed without a session', async () => {
  assert.equal((await request('/api/v1/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ priceId: 'price_plus_m' }) })).status, 401);
  assert.equal((await request('/api/v1/payments/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401);
  assert.equal((await request('/api/v1/me/payments')).status, 401);
});

test('webhook with no configured secret is refused', async () => {
  const secretless = new Miniflare({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-11-01',
    d1Databases: ['DB'],
    bindings: { ENVIRONMENT: 'test', APP_DOMAIN: 'example.com' },
  });
  try {
    const raw = capturedEvent();
    const response = await secretless.dispatchFetch('https://pay.example.com/api/v1/webhooks/razorpay', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': sign(raw) },
      body: raw,
    });
    assert.equal(response.status, 503);
  } finally {
    await secretless.dispose();
  }
});

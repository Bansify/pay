import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

let mf, db;

before(async () => {
  const bundle = await build({
    entryPoints: ['src/index.ts'],
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'browser',
  });
  mf = new Miniflare({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-11-01',
    d1Databases: ['DB'],
    bindings: {
      ENVIRONMENT: 'production',
      AUTH_HUB_URL: 'https://auth.example.com',
      APP_DOMAIN: 'example.com',
      PAY_INTERNAL_TOKEN: 'secret',
      PROVIDER: 'free',
    },
    outboundService(request) {
      if (request.url === 'https://auth.example.com/api/auth/me') {
        const auth = request.headers.get('authorization');
        if (auth === 'Bearer valid-user-token') {
          return new Response(
            JSON.stringify({ user: { id: 'u_free_1', email: 'free@example.com', first_name: 'Free' } }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
      }
      return new Response('unexpected', { status: 500 });
    },
  });
  db = await mf.getD1Database('DB');
  for (const file of ['migrations/0001_init.sql', 'migrations/0002_orders.sql', 'migrations/0003_unified_plus.sql']) {
    const sql = (await readFile(file, 'utf8')).replace(/^--.*$/gm, '');
    for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) {
      await db.prepare(statement).run();
    }
  }
});

after(async () => {
  if (mf) await mf.dispose();
});

const request = (path, options = {}) => mf.dispatchFetch('https://pay.example.com' + path, options);

test('products and health advertise free launch offer mode', async () => {
  const health = await (await request('/api/health')).json();
  assert.equal(health.ok, true);
  assert.equal(health.provider, 'free');

  const catalog = await (await request('/api/v1/products')).json();
  assert.equal(catalog.provider, 'free');
  assert.equal(catalog.freeOffer, true);
  assert.equal(catalog.freeOfferMaxMonths, 3);
  assert.ok(catalog.products.length >= 1);
});

test('free checkout requires auth, blocks 12-month plan, and disables mock pay', async () => {
  const unauth = await request('/api/v1/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ priceId: 'price_plus_3m' }),
  });
  assert.equal(unauth.status, 401);

  const annual = await request('/api/v1/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer valid-user-token' },
    body: JSON.stringify({ priceId: 'price_plus_12m' }),
  });
  assert.equal(annual.status, 403);
  assert.equal((await annual.json()).error, 'plan_not_in_free_offer');

  const ordersCount = (await db.prepare('SELECT COUNT(*) AS n FROM orders WHERE user_id = ?').bind('u_free_1').first()).n;
  assert.equal(ordersCount, 0);

  const mock = await request('/api/v1/mock/pay', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-internal-token': 'secret' },
    body: JSON.stringify({ orderId: 'ord_nope' }),
  });
  assert.equal(mock.status, 403);
});

test('free checkout grants ₹0 Bansify Plus (3 months) once and prevents duplicate stacking', async () => {
  const firstRes = await request('/api/v1/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer valid-user-token' },
    body: JSON.stringify({ priceId: 'price_plus_3m' }),
  });
  assert.equal(firstRes.status, 200);
  const first = await firstRes.json();
  assert.equal(first.ok, true);
  assert.equal(first.provider, 'free');
  assert.equal(first.freeOffer, true);
  assert.equal(first.order.amountPaise, 0);
  assert.equal(first.entitlements['bansify.plus'], true);
  assert.equal(first.entitlements['accounts.verified_badge'], true);
  assert.equal(first.entitlements['drive.storage.extra_gb'], 100);

  const paymentsCount = (await db.prepare('SELECT COUNT(*) AS n FROM payments WHERE user_id = ?').bind('u_free_1').first()).n;
  assert.equal(paymentsCount, 1);
  const paymentRow = await db.prepare('SELECT amount_paise FROM payments WHERE user_id = ?').bind('u_free_1').first();
  assert.equal(paymentRow.amount_paise, 0);

  const secondRes = await request('/api/v1/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer valid-user-token' },
    body: JSON.stringify({ priceId: 'price_plus_3m' }),
  });
  assert.equal(secondRes.status, 200);
  const second = await secondRes.json();
  assert.equal(second.ok, true);
  assert.equal(second.alreadyActive, true);

  const paymentsAfter = (await db.prepare('SELECT COUNT(*) AS n FROM payments WHERE user_id = ?').bind('u_free_1').first()).n;
  assert.equal(paymentsAfter, 1);
});

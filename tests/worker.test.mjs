import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';
let mf, db;
before(async () => {
  const bundle = await build({entryPoints:['src/index.ts'], bundle:true, format:'esm', write:false, platform:'browser'});
  mf = new Miniflare({modules:true, script:bundle.outputFiles[0].text, compatibilityDate:'2025-11-01', d1Databases:['DB'], bindings:{ENVIRONMENT:'test', AUTH_HUB_URL:'https://example.com', APP_DOMAIN:'example.com', PAY_INTERNAL_TOKEN:'secret', PROVIDER:'mock'}});
  db = await mf.getD1Database('DB');
  for (const file of ['migrations/0001_init.sql','migrations/0002_orders.sql']) {
    // D1 exec processes one statement per line, so split the migration into statements.
    const sql=(await readFile(file,'utf8')).replace(/^--.*$/gm,'');
    for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean)) await db.prepare(statement).run();
  }
});
after(async()=>{if(mf) await mf.dispose()});
const request = (path, options={}) => mf.dispatchFetch('https://pay.example.com'+path, options);
async function order(id, status='created') { await db.prepare("INSERT INTO orders (id,user_id,price_id,product_id,amount_paise,currency,status,provider,created_at) VALUES (?,'u1','price_plus_m','prod_plus',9900,'INR',?,'mock',0)").bind(id,status).run(); }
async function pay(id){return request('/api/v1/mock/pay',{method:'POST',headers:{'content-type':'application/json','x-internal-token':'secret'},body:JSON.stringify({orderId:id})});}
test('health, catalog and internal authorization',async()=>{let r=await request('/api/health');assert.equal(r.status,200);assert.equal((await r.json()).ok,true);r=await request('/api/v1/products');assert.equal((await r.json()).products.length,3);assert.equal((await request('/api/v1/entitlements/u1')).status,403);});
test('atomic replay-safe settlement extends calendar months',async()=>{
 await db.prepare("INSERT INTO subscriptions (id,user_id,product_id,price_id,status,current_period_end,created_at,updated_at) VALUES ('existing','u1','prod_plus','price_plus_m','active',?,0,0)").bind(Date.UTC(2030,0,31,12)).run();
 await order('ord_123'); const responses=await Promise.all([pay('ord_123'),pay('ord_123')]); assert.deepEqual(responses.map(r=>r.status),[200,200]);
 let sub=await db.prepare("SELECT current_period_end FROM subscriptions WHERE id = 'sub_123'").first();assert.equal(sub.current_period_end,Date.UTC(2030,1,28,12));
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM payments').first()).n,1);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).n,1);
 const ent=await db.prepare("SELECT expires_at FROM entitlements WHERE user_id='u1' AND key='bansify.plus'").first(); assert.equal(ent.expires_at,sub.current_period_end);
});
test('reject non-created orders and unauthenticated callers',async()=>{await order('ord_cancel','cancelled');assert.equal((await pay('ord_cancel')).status,409);const r=await request('/api/v1/mock/pay',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({orderId:'ord_cancel'})});assert.equal(r.status,401)});
test('settlement rolls back all writes on failure',async()=>{await order('ord_fail');await db.prepare("CREATE TRIGGER fail_audit BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT, 'test failure'); END").run();assert.equal((await pay('ord_fail')).status,500);await db.prepare('DROP TRIGGER fail_audit').run();assert.equal((await db.prepare("SELECT status FROM orders WHERE id='ord_fail'").first()).status,'created');assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM payments WHERE provider_payment_id='mock_fail'").first()).n,0)});

test('requires JSON for mutation requests',async()=>{assert.equal((await request('/api/v1/mock/pay',{method:'POST',body:'{}'})).status,415)});
test('production disables mock settlement and defaults to disabled provider',async()=>{
 const bundle=await build({entryPoints:['src/index.ts'],bundle:true,format:'esm',write:false,platform:'browser'});
 const production=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2025-11-01',d1Databases:['DB'],bindings:{ENVIRONMENT:'production',AUTH_HUB_URL:'https://example.com',APP_DOMAIN:'example.com',PAY_INTERNAL_TOKEN:'secret'}});
 try { const r=await production.dispatchFetch('https://pay.example.com/api/v1/mock/pay',{method:'POST',headers:{'content-type':'application/json','x-internal-token':'secret'},body:'{"orderId":"ord_123"}'});assert.equal(r.status,403); } finally {await production.dispose();}
});
test('health reports missing or failing database as unhealthy',async()=>{
 const bundle=await build({entryPoints:['src/index.ts'],bundle:true,format:'esm',write:false,platform:'browser'});
 const worker=(await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))).default;
 for(const DB of [undefined,{prepare(){throw new Error('unavailable')}}]){
  const response=await worker.fetch(new Request('https://example.com/api/health'),{DB,ENVIRONMENT:'production'});
  assert.equal(response.status,503);const body=await response.json();assert.equal(body.ok,false);assert.equal(body.provider,'disabled');
 }
});

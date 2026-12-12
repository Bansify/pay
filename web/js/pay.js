const view = document.querySelector('#view');
const search = document.querySelector('#search');
const ACCOUNTS_ORIGIN = 'https://accounts.bansify.com';
const fallbackAvatar = document.querySelector('#account-fallback');
const accountMenuEl = document.querySelector('bansify-account-menu');
let session = { authenticated: false, user: null };
let products = [], filter = 'All plans', renderVersion = 0;

/* The shared Accounts widget renders the avatar (and a Sign in pill when signed out),
 * so pay does not draw a second, slightly different account menu. It fetches
 * /auth/me itself with credentials and CORS is allowed for pay.bansify.com. */
document.addEventListener('bansify-session', event => {
  session = event.detail || { authenticated: false, user: null };
  if (fallbackAvatar && session.user) fallbackAvatar.hidden = true;
  if (session.authenticated && location.hash.startsWith('#/account')) route();
});
import(ACCOUNTS_ORIGIN + '/widget/account-menu.js')
  .then(() => {
    if (accountMenuEl) accountMenuEl.hidden = false;
    if (fallbackAvatar) fallbackAvatar.hidden = true;
  })
  .catch(() => { /* keep the plain avatar link as the fallback */ });
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits: Number(n)%100 ? 2 : 0}).format(Number(n)/100);
const interval = s => ({month:'/mo',year:'/yr',once:' once'}[s] || '');
const when = ms => new Date(Number(ms)).toLocaleDateString('en-IN', {dateStyle:'medium'});
async function api(path, options = {}) { try { const response = await fetch(path,{credentials:'include',headers:{'content-type':'application/json'},...options}); return {status:response.status,ok:response.ok,body:await response.json()}; } catch { return {status:0,ok:false,body:{error:'network_error'}}; } }
const signin = () => 'https://accounts.bansify.com/signin?next=' + encodeURIComponent(location.href);
function setNav(name){document.querySelectorAll('[data-nav]').forEach(a=>a.classList.toggle('active',a.dataset.nav===name));}
function fail(text){return `<div class="notice error">${escapeHTML(text)}</div>`}
const SIGN_IN_PANEL = `<div class="panel"><h3>Sign in to continue</h3><p class="muted">Use your Bansify account to choose a plan.</p><br><a class="button" href="${signin()}">Sign in</a></div>`;

/** Razorpay's hosted Checkout script is loaded only when a payment actually starts. */
let razorpayLoader;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayLoader) razorpayLoader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    const timer = setTimeout(() => { script.remove(); reject(new Error('Checkout could not load. Check your connection and try again.')); }, 20000);
    script.onload = () => { clearTimeout(timer); window.Razorpay ? resolve() : reject(new Error('Checkout could not start. Please try again.')); };
    script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('Checkout could not load. Check your connection and try again.')); };
    document.head.append(script);
  }).catch(error => { razorpayLoader = null; throw error; });
  return razorpayLoader;
}

function cards(){const q=search.value.trim().toLowerCase(); const shown=products.filter(p=>(filter==='All plans'||(filter==='Bundles'&&p.code==='bansify_plus')||(filter==='Storage'&&p.code==='drive_storage_100')||(filter==='Add-ons'&&p.kind==='addon')) && (p.name+' '+(p.description||'')).toLowerCase().includes(q));
return shown.length ? shown.map((p,i)=>{const price=p.prices?.[0];return `<article class="card ${p.code==='bansify_plus'?'featured':''}"><span class="card-icon material-symbols-outlined">${p.code==='drive_storage_100'?'cloud':p.code==='verified_badge'?'verified':'auto_awesome'}</span><div><h3>${escapeHTML(p.name)}</h3><p class="muted">${escapeHTML(p.description||'')}</p></div>${price?`<div class="price">${money(price.amountPaise)}<small>${escapeHTML(interval(price.interval))}</small></div><button class="button" data-price="${escapeHTML(price.id)}">Choose plan</button>`:''}</article>`}).join(''):'<div class="notice">No plans match your search.</div>';}
async function plans(version){setNav('plans');view.innerHTML='<div class="notice">Loading plans…</div>';const [catalog,sub]=await Promise.all([api('/api/v1/products'),api('/api/v1/me/subscriptions')]);if(version!==renderVersion)return;if(!catalog.ok){view.innerHTML=fail('Plans are temporarily unavailable. Please try again later.');return;} products=catalog.body.products||[];const active=(sub.body.subscriptions||[]).find(s=>s.status==='active'&&(!s.currentPeriodEnd||s.currentPeriodEnd>Date.now())); view.innerHTML=`<div class="chips">${['All plans','Bundles','Storage','Add-ons'].map(x=>`<button class="chip ${x===filter?'active':''}" data-filter="${x}">${x}</button>`).join('')}</div><section class="hero"><span class="eyebrow">${active?'Active plan':'Your Bansify account'}</span><h2>${active?escapeHTML(active.productName):'Everything in one place'}</h2><p class="muted">${active?(active.currentPeriodEnd?'Access until '+escapeHTML(when(active.currentPeriodEnd)):'Your plan is active.'):'Explore plans and add-ons for your Bansify services.'}</p><a class="button secondary" href="#/account">${active?'View your account':'View subscriptions'}</a></section><div class="section-heading"><div><h2>Explore plans</h2><p class="muted">Pick only the Bansify services you need.</p></div></div><div class="cards" id="cards">${cards()}</div>`;}
async function account(version){setNav('account');view.innerHTML='<div class="notice">Loading your account…</div>';const [subs,ent]=await Promise.all([api('/api/v1/me/subscriptions'),api('/api/v1/me/entitlements')]);if(version!==renderVersion)return;if(subs.status===401||ent.status===401){view.innerHTML=`<h2 class="page-title">Your account</h2>${SIGN_IN_PANEL}`;return}if(!subs.ok||!ent.ok){view.innerHTML=fail('Could not load your account. Please try again.');return}const rows=subs.body.subscriptions||[], keys=Object.entries(ent.body.entitlements||{}); const who=session.user?`<p class="muted">Signed in as ${escapeHTML(session.user.email||session.user.username||'')}</p>`:''; view.innerHTML=`<h2 class="page-title">Your account</h2>${who}<div class="section-heading"><h2>Subscriptions</h2></div><div class="stack">${rows.length?rows.map(s=>`<div class="panel"><div class="row"><h3>${escapeHTML(s.productName||s.productId)}</h3><span class="badge">${escapeHTML(s.status)}</span></div><p class="muted">${s.currentPeriodEnd?'Access until '+escapeHTML(when(s.currentPeriodEnd)):'No expiry date'}</p></div>`).join(''):'<div class="notice">No subscriptions yet. Browse plans to get started.</div>'}</div><div class="section-heading"><h2>Unlocked benefits</h2></div><div class="panel">${keys.length?keys.map(([k,v])=>`<div class="summary"><code>${escapeHTML(k)}</code><strong>${escapeHTML(JSON.stringify(v))}</strong></div>`).join(''):'<p class="muted">No benefits unlocked yet.</p>'}</div>`;}

async function billing(version){
  setNav('billing');
  view.innerHTML=`<a class="back" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to plans</a><h2 class="page-title">Billing & invoices</h2><div class="section-heading"><div><h2>Saved methods</h2><p class="muted">Manage your payment methods</p></div></div><div class="panel"><p class="muted">Cards and UPI mandates are managed by Razorpay at checkout. Nothing is stored on Bansify servers.</p></div><div class="section-heading"><h2>Billing history</h2></div><div id="history" class="panel"><p class="muted">Loading payments…</p></div>`;
  const result = await api('/api/v1/me/payments');
  if (version !== renderVersion) return;
  const box = document.querySelector('#history');
  if (!box) return;
  if (result.status === 401) { box.innerHTML = `<p class="muted">Sign in to see your payments.</p><br><a class="button" href="${signin()}">Sign in</a>`; return; }
  const rows = result.ok ? (result.body.payments || []) : [];
  box.innerHTML = rows.length
    ? rows.map(p => `<div class="row"><div><strong>${money(p.amountPaise)}</strong><p class="muted">${escapeHTML(when(p.createdAt))} · <code>${escapeHTML(p.providerPaymentId || p.id)}</code></p></div><span class="badge">${escapeHTML(p.status)}</span></div>`).join('')
    : '<p class="muted">No payments yet.</p>';
}

/** Starts a Razorpay checkout for an order returned by the Worker. */
async function openRazorpay(checkout, orderId, version) {
  await loadRazorpay();
  if (version !== renderVersion) return;
  const rzp = new window.Razorpay({
    key: checkout.keyId,
    order_id: checkout.razorpayOrderId,
    amount: checkout.amountPaise,
    currency: checkout.currency,
    name: checkout.name,
    description: checkout.description,
    prefill: checkout.prefill || {},
    notes: checkout.notes || {},
    theme: { color: '#8b7cf6' },
    handler: async response => {
      view.innerHTML = '<div class="notice">Verifying your payment…</div>';
      const verified = await api('/api/v1/payments/verify', { method: 'POST', body: JSON.stringify({
        orderId,
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature,
      }) });
      if (verified.ok) { location.hash = '#/paid?order=' + encodeURIComponent(orderId); return; }
      view.innerHTML = `<a class="back" href="#/">← Back to plans</a><h2 class="page-title">Payment status</h2><div class="panel">${fail('Your payment reached Razorpay but is still being confirmed. It will activate automatically in a minute.')}<p class="muted">Reference: <code>${escapeHTML(response.razorpay_payment_id)}</code></p><br><a class="button" href="#/account">Check my account</a></div>`;
    },
    modal: {
      ondismiss: () => {
        if (version !== renderVersion) return;
        view.innerHTML = `<a class="back" href="#/">← Back to plans</a><h2 class="page-title">Checkout</h2><div class="panel"><p class="muted">Checkout was closed. No money was taken.</p><br><button class="button" data-price="${escapeHTML(checkout.priceId || '')}" id="retry-checkout">Try again</button></div>`;
      },
    },
  });
  rzp.on('payment.failed', response => {
    const reason = response?.error?.description || 'The payment could not be completed.';
    view.innerHTML = `<a class="back" href="#/">← Back to plans</a><h2 class="page-title">Payment failed</h2><div class="panel">${fail(reason)}<p class="muted">No money was taken. You can try again with another method.</p></div>`;
  });
  rzp.open();
}

async function checkout(price,version){setNav('plans');view.innerHTML='<div class="notice">Starting checkout…</div>';const result=await api('/api/v1/checkout',{method:'POST',body:JSON.stringify({priceId:price})});if(version!==renderVersion)return;
  if(result.status===401){view.innerHTML=`<div class="panel"><h2>Sign in to continue</h2><p class="muted">Use your Bansify account to choose a plan.</p><br><a class="button" href="${signin()}">Sign in</a></div>`;return}
  if(!result.ok){
    const code=result.body?.error||'';
    const text=code==='provider_not_configured'||code==='provider_disabled'||code==='provider_unavailable'
      ? 'Payments are not switched on yet. No money was taken.'
      : 'Checkout is not available right now. No payment was taken.';
    view.innerHTML=`<a class="back" href="#/">← Back to plans</a><h2 class="page-title">Checkout</h2>${fail(text)}`;return;
  }
  if(result.body.provider==='razorpay'&&result.body.checkout){
    const payload={...result.body.checkout,priceId:price};
    try{await openRazorpay(payload,result.body.order.id,version);}catch(error){view.innerHTML=`<a class="back" href="#/">← Back to plans</a><h2 class="page-title">Checkout</h2>${fail(error.message||'Checkout could not start.')}`;}
    return;
  }
  if(result.body.checkoutUrl){location.href=result.body.checkoutUrl;return}
  view.innerHTML=`<a class="back" href="#/">← Back to plans</a><h2 class="page-title">Checkout</h2>${fail('Checkout is not available right now. No payment was taken.')}`;}

function pay(params){setNav('plans');const id=params.get('order'),amount=Number(params.get('amount')||0),name=params.get('name')||'Your selection';view.innerHTML=`<a class="back" href="#/">← Back to plans</a><h2 class="page-title">Checkout · Payment</h2><div class="stack"><div class="notice">Test mode: no money moves and no card details are collected.</div><div class="panel"><span class="eyebrow">Order summary</span><h2>${escapeHTML(name)}</h2><p class="muted"><code>${escapeHTML(id||'Unknown order')}</code></p><div class="summary"><span>Total</span><strong>${money(amount)}${escapeHTML(interval(params.get('interval')))}</strong></div><br><button id="pay" class="button">Complete test payment</button></div><div id="result"></div></div>`;document.querySelector('#pay').onclick=async e=>{e.currentTarget.disabled=true;const r=await api('/api/v1/mock/pay',{method:'POST',body:JSON.stringify({orderId:id})});if(r.status===401){location.href=signin();return}document.querySelector('#result').innerHTML=r.ok?'<div class="notice">Payment simulated successfully. <a href="#/account">View your account →</a></div>':fail('Could not complete test payment. Please try again.');e.currentTarget.disabled=false;};}

/** Return page: shows activation, then reflects the subscription the webhook granted. */
async function paid(params, version) {
  setNav('account');
  const orderId = params.get('order') || '';
  view.innerHTML = `<h2 class="page-title">Payment received</h2><div class="panel"><h3>Activating your plan…</h3><p class="muted">This usually takes a few seconds.</p>${orderId?`<p class="muted">Reference: <code>${escapeHTML(orderId)}</code></p>`:''}</div>`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const [subs, ent] = await Promise.all([api('/api/v1/me/subscriptions'), api('/api/v1/me/entitlements')]);
    if (version !== renderVersion) return;
    const active = (subs.body?.subscriptions || []).find(s => s.status === 'active' && (!s.currentPeriodEnd || s.currentPeriodEnd > Date.now()));
    if (subs.ok && active) {
      const keys = Object.entries(ent.body?.entitlements || {});
      view.innerHTML = `<h2 class="page-title">You're all set</h2><div class="panel"><h3>${escapeHTML(active.productName || 'Your plan')} is active</h3><p class="muted">${active.currentPeriodEnd ? 'Access until ' + escapeHTML(when(active.currentPeriodEnd)) : 'Your plan is active.'}</p>${keys.length ? keys.map(([k, v]) => `<div class="summary"><code>${escapeHTML(k)}</code><strong>${escapeHTML(JSON.stringify(v))}</strong></div>`).join('') : ''}<br><a class="button" href="#/account">View your account</a></div>`;
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
    if (version !== renderVersion) return;
  }
  view.innerHTML = `<h2 class="page-title">Payment received</h2><div class="panel"><h3>Still activating</h3><p class="muted">Razorpay confirmed your payment. Your plan will appear here automatically — no need to pay again.</p><br><a class="button" href="#/account">Check my account</a></div>`;
}

function route(){const version=++renderVersion;const [path,query='']=location.hash.replace(/^#/,'').split('?');const params=new URLSearchParams(query);if(path==='/account')return account(version);if(path==='/billing')return billing(version);if(path==='/checkout'&&params.get('price'))return checkout(params.get('price'),version);if(path==='/pay')return pay(params);if(path==='/paid')return paid(params,version);return plans(version)}
view.addEventListener('click',e=>{const f=e.target.closest('[data-filter]');if(f){filter=f.dataset.filter;view.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x.dataset.filter===filter));document.querySelector('#cards').innerHTML=cards()}const retry=e.target.closest('#retry-checkout');if(retry&&retry.dataset.price)location.hash='#/checkout?price='+encodeURIComponent(retry.dataset.price);const p=e.target.closest('[data-price]');if(p)location.hash='#/checkout?price='+encodeURIComponent(p.dataset.price)});search.addEventListener('input',()=>{const el=document.querySelector('#cards');if(el)el.innerHTML=cards()});window.addEventListener('hashchange',route);route();

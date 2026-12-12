const view = document.querySelector('#view');
const search = document.querySelector('#search');
const ACCOUNTS_ORIGIN = 'https://accounts.bansify.com';
const fallbackAvatar = document.querySelector('#account-fallback');
const accountMenuEl = document.querySelector('bansify-account-menu');
const drawerEl = document.querySelector('#drawer');
const drawerBackdrop = document.querySelector('#drawer-backdrop');
const menuOpenBtn = document.querySelector('#menu-open');
const drawerToggleBtn = document.querySelector('#drawer-toggle');
const themeToggleBtn = document.querySelector('#theme-toggle');
const themeIcon = document.querySelector('#theme-icon');
const drawerAvatar = document.querySelector('#drawer-avatar');
const drawerName = document.querySelector('#drawer-name');
const drawerEmail = document.querySelector('#drawer-email');
const pageIcon = document.querySelector('#page-icon');
const pageTitle = document.querySelector('#page-title');
const pageSubtitle = document.querySelector('#page-subtitle');

let session = { authenticated: false, user: null };
let products = [];
let filter = 'All plans';
let renderVersion = 0;

/* ── Theme Toggle (Dark / Light synced with tokens.css) ─────────────────── */

function applyTheme(theme) {
  const mode = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', mode === 'light' ? '#F7F5FA' : '#121118');
  if (themeIcon) themeIcon.textContent = mode === 'dark' ? 'light_mode' : 'dark_mode';
  try { localStorage.setItem('bansify-pay-theme', mode); } catch { /* ignore */ }
}

applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');

if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });
}

/* ── Drawer (Mobile slide-out + Desktop collapsible rail) ───────────────── */

const isDesktop = () => window.matchMedia('(min-width: 960px)').matches;

function setDrawerOpen(open) {
  document.body.classList.toggle('drawer-open', open);
  if (menuOpenBtn) menuOpenBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

try {
  if (localStorage.getItem('bansify-pay-rail') === '1') {
    document.body.classList.add('sidebar-collapsed');
  }
} catch { /* ignore */ }

if (menuOpenBtn) {
  menuOpenBtn.addEventListener('click', () => {
    if (isDesktop()) {
      document.body.classList.toggle('sidebar-collapsed');
      try {
        localStorage.setItem('bansify-pay-rail', document.body.classList.contains('sidebar-collapsed') ? '1' : '0');
      } catch { /* ignore */ }
    } else {
      setDrawerOpen(!document.body.classList.contains('drawer-open'));
    }
  });
}

if (drawerToggleBtn) {
  drawerToggleBtn.addEventListener('click', () => {
    if (isDesktop()) {
      document.body.classList.toggle('sidebar-collapsed');
      try {
        localStorage.setItem('bansify-pay-rail', document.body.classList.contains('sidebar-collapsed') ? '1' : '0');
      } catch { /* ignore */ }
    } else {
      setDrawerOpen(false);
    }
  });
}

if (drawerBackdrop) {
  drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));
}

if (drawerEl) {
  drawerEl.addEventListener('click', e => {
    if (e.target.closest('a') && !isDesktop()) setDrawerOpen(false);
  });
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('drawer-open')) {
    setDrawerOpen(false);
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    search.focus();
    search.select();
  }
});

/* ── Shared Bansify Accounts Widget (trusted *.bansify.com origins only) ── */

function syncSessionProfile() {
  const user = session && session.user ? session.user : null;
  const fullName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || user.username || 'Bansify Account'
    : 'Bansify Account';
  const emailText = user ? (user.email || user.username || 'Signed in') : 'Sign in to manage plans';
  const initial = (fullName || emailText || 'B').trim().slice(0, 1).toUpperCase() || 'B';

  if (drawerName) drawerName.textContent = fullName;
  if (drawerEmail) drawerEmail.textContent = emailText;
  if (drawerAvatar) drawerAvatar.textContent = initial;
  if (fallbackAvatar) fallbackAvatar.textContent = initial;
}

document.addEventListener('bansify-session', event => {
  session = event.detail || { authenticated: false, user: null };
  syncSessionProfile();
  if (fallbackAvatar && session.user) fallbackAvatar.hidden = true;
  if (session.authenticated && (location.hash.startsWith('#/account') || location.hash.startsWith('#/benefits'))) route();
});

const isBansifyOrigin = location.hostname === 'bansify.com' || location.hostname.endsWith('.bansify.com');
if (isBansifyOrigin) {
  import(ACCOUNTS_ORIGIN + '/widget/account-menu.js')
    .then(() => {
      if (accountMenuEl) accountMenuEl.hidden = false;
      if (fallbackAvatar) fallbackAvatar.hidden = true;
    })
    .catch(() => { /* keep the plain avatar link as the fallback */ });
}

/* ── Helpers ────────────────────────────────────────────────────────────── */

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: Number(n) % 100 ? 2 : 0 }).format(Number(n) / 100);
const interval = s => ({ month: '/mo', year: '/yr', once: ' once' }[s] || '');
const when = ms => new Date(Number(ms)).toLocaleDateString('en-IN', { dateStyle: 'medium' });

async function api(path, options = {}) {
  try {
    const response = await fetch(path, { credentials: 'include', headers: { 'content-type': 'application/json' }, ...options });
    return { status: response.status, ok: response.ok, body: await response.json() };
  } catch {
    return { status: 0, ok: false, body: { error: 'network_error' } };
  }
}

const signin = () => 'https://accounts.bansify.com/signin?next=' + encodeURIComponent(location.href);
const fail = text => `<div class="notice error">${escapeHTML(text)}</div>`;
const signInPanel = () => `<div class="panel"><h3>Sign in to continue</h3><p class="muted">Use your Bansify account to manage subscriptions, unlocked benefits and receipts.</p><div class="panel-actions"><a class="primary-btn" href="${signin()}">Sign in with Bansify</a></div></div>`;

function setNav(name) {
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
}

function setPageHeader(icon, tone, title, subtitle) {
  if (pageIcon) {
    pageIcon.className = `seal seal-${tone} seal-lg`;
    pageIcon.innerHTML = `<span class="material-symbols-outlined">${escapeHTML(icon)}</span>`;
  }
  if (pageTitle) pageTitle.textContent = title;
  if (pageSubtitle) pageSubtitle.textContent = subtitle;
}

const SEAL_TONES = ['peach', 'blue', 'mint', 'purple', 'cyan', 'rose'];

function productStyle(product, idx) {
  if (product.code === 'bansify_plus') return { icon: 'auto_awesome', tone: 'peach' };
  if (product.code === 'verified_badge') return { icon: 'verified', tone: 'blue' };
  if (product.code === 'drive_storage_100') return { icon: 'cloud', tone: 'mint' };
  return { icon: 'workspace_premium', tone: SEAL_TONES[idx % SEAL_TONES.length] };
}

/** Razorpay's hosted Checkout script is loaded only when a payment actually starts. */
let razorpayLoader;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayLoader) {
    razorpayLoader = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      const timer = setTimeout(() => { script.remove(); reject(new Error('Checkout could not load. Check your connection and try again.')); }, 20000);
      script.onload = () => { clearTimeout(timer); window.Razorpay ? resolve() : reject(new Error('Checkout could not start. Please try again.')); };
      script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('Checkout could not load. Check your connection and try again.')); };
      document.head.append(script);
    }).catch(error => { razorpayLoader = null; throw error; });
  }
  return razorpayLoader;
}

/* ── Product Cards Renderer ─────────────────────────────────────────────── */

function renderProductCards() {
  const q = search.value.trim().toLowerCase();
  const shown = products.filter(p =>
    (filter === 'All plans' ||
      (filter === 'Bundles' && p.code === 'bansify_plus') ||
      (filter === 'Storage' && p.code === 'drive_storage_100') ||
      (filter === 'Add-ons' && p.kind === 'addon')) &&
    (p.name + ' ' + (p.description || '')).toLowerCase().includes(q)
  );

  if (!shown.length) {
    return '<div class="notice">No plans match your search.</div>';
  }

  const ordered = [...shown].sort((a, b) => (a.code === 'bansify_plus' ? -1 : b.code === 'bansify_plus' ? 1 : 0));

  return ordered.map((p, idx) => {
    const price = p.prices?.[0];
    const style = productStyle(p, idx);
    const isPlus = p.code === 'bansify_plus';
    return `<article class="tile-card interactive ${isPlus && ordered.length > 2 ? 'plan-featured' : ''}">
      <span class="seal seal-${style.tone} seal-md" aria-hidden="true">
        <span class="material-symbols-outlined">${style.icon}</span>
      </span>
      <div>
        <h3>${escapeHTML(p.name)}</h3>
        <p class="tile-desc">${escapeHTML(p.description || '')}</p>
      </div>
      ${price ? `<div class="plan-footer">
        <div class="price-row">${money(price.amountPaise)}<small>${escapeHTML(interval(price.interval))}</small></div>
        <button type="button" class="${isPlus ? 'primary-btn' : 'tonal-btn'}" data-price="${escapeHTML(price.id)}">Choose plan</button>
      </div>` : ''}
    </article>`;
  }).join('');
}

function filterControlsHTML() {
  return `<div class="filter-group" role="tablist" aria-label="Filter plans">
    ${['All plans', 'Bundles', 'Storage', 'Add-ons'].map(x => `<button type="button" class="filter-tab ${x === filter ? 'active' : ''}" data-filter="${x}">${x}</button>`).join('')}
  </div>`;
}

/* ── Views ──────────────────────────────────────────────────────────────── */

async function homeView(version, mode = 'home') {
  const isCatalog = mode === 'plans';
  setNav(isCatalog ? 'plans' : 'home');
  if (isCatalog) {
    setPageHeader('workspace_premium', 'peach', 'Plans & add-ons', 'Pick only the Bansify services and storage you need');
  } else {
    setPageHeader('home', 'blue', 'Home', 'Plans overview, active subscription and quick access');
  }

  view.innerHTML = '<div class="notice">Loading plans…</div>';
  const [catalog, sub] = await Promise.all([api('/api/v1/products'), api('/api/v1/me/subscriptions')]);
  if (version !== renderVersion) return;
  if (!catalog.ok) {
    view.innerHTML = fail('Plans are temporarily unavailable. Please try again later.');
    return;
  }

  products = catalog.body.products || [];
  const active = (sub.body?.subscriptions || []).find(s => s.status === 'active' && (!s.currentPeriodEnd || s.currentPeriodEnd > Date.now()));

  const featuredBanner = !isCatalog ? `
    <section class="featured-card">
      <div class="featured-body">
        <div class="featured-top">
          <span class="seal seal-peach seal-sm" aria-hidden="true">
            <span class="material-symbols-outlined">${active ? 'verified_user' : 'workspace_premium'}</span>
          </span>
          <h2>${active ? escapeHTML(active.productName) : 'Billing & plan overview'}</h2>
        </div>
        <p>${active
          ? (active.currentPeriodEnd ? 'Your plan is active until ' + escapeHTML(when(active.currentPeriodEnd)) + '.' : 'Your subscription is active across Bansify services.')
          : 'Manage your Bansify Plus bundle, Drive storage and verified badge in one place.'}</p>
      </div>
      <a class="tonal-btn" href="${active ? '#/account' : '#/plans'}">${active ? 'Review' : 'Explore'}</a>
    </section>` : '';

  const shortcutsSection = !isCatalog ? `
    <div class="section-bar">
      <div>
        <h2>Quick access</h2>
        <p class="muted">Common billing and account views for Bansify Pay.</p>
      </div>
    </div>
    <div class="card-grid shortcuts-grid">
      <a class="tile-card" href="#/account">
        <span class="seal seal-purple seal-md" aria-hidden="true">
          <span class="material-symbols-outlined">subscriptions</span>
        </span>
        <div>
          <h3>Subscriptions</h3>
          <p class="tile-desc">Active plans, renewals and expiry dates</p>
        </div>
      </a>
      <a class="tile-card" href="#/benefits">
        <span class="seal seal-mint seal-md" aria-hidden="true">
          <span class="material-symbols-outlined">verified</span>
        </span>
        <div>
          <h3>Unlocked benefits</h3>
          <p class="tile-desc">Entitlements synced to Drive and Accounts</p>
        </div>
      </a>
      <a class="tile-card" href="#/billing">
        <span class="seal seal-cyan seal-md" aria-hidden="true">
          <span class="material-symbols-outlined">receipt_long</span>
        </span>
        <div>
          <h3>Billing &amp; invoices</h3>
          <p class="tile-desc">Payment methods and Razorpay history</p>
        </div>
      </a>
    </div>` : '';

  view.innerHTML = `${featuredBanner}
    <div class="section-bar">
      <div>
        <h2>${isCatalog ? 'Available plans' : 'Explore plans'}</h2>
        <p class="muted">Transparent monthly pricing in INR with instant activation.</p>
      </div>
      ${filterControlsHTML()}
    </div>
    <div class="card-grid plans-grid" id="cards">${renderProductCards()}</div>
    ${shortcutsSection}`;
}

async function accountView(version) {
  setNav('account');
  setPageHeader('subscriptions', 'purple', 'Subscriptions', 'Active plans and renewal schedule for your Bansify account');
  view.innerHTML = '<div class="notice">Loading your subscriptions…</div>';

  const [subs, ent] = await Promise.all([api('/api/v1/me/subscriptions'), api('/api/v1/me/entitlements')]);
  if (version !== renderVersion) return;
  if (subs.status === 401 || ent.status === 401) {
    view.innerHTML = signInPanel();
    return;
  }
  if (!subs.ok || !ent.ok) {
    view.innerHTML = fail('Could not load your account. Please try again.');
    return;
  }

  const rows = subs.body.subscriptions || [];
  const keys = Object.entries(ent.body.entitlements || {});
  const who = session.user
    ? `<p class="muted" style="margin-bottom:14px">Signed in as ${escapeHTML(session.user.email || session.user.username || '')}</p>`
    : '';

  view.innerHTML = `${who}
    <div class="section-bar">
      <div>
        <h2>Your subscriptions</h2>
        <p class="muted">Plans currently linked to your Bansify account.</p>
      </div>
      <a class="tonal-btn" href="#/plans">Browse plans</a>
    </div>
    <div class="panel">
      ${rows.length
        ? rows.map(s => `<div class="list-row">
            <div class="list-row-left">
              <span class="seal seal-purple seal-sm" aria-hidden="true">
                <span class="material-symbols-outlined">workspace_premium</span>
              </span>
              <div>
                <div class="list-row-title">${escapeHTML(s.productName || s.productId)}</div>
                <div class="list-row-meta">${s.currentPeriodEnd ? 'Access until ' + escapeHTML(when(s.currentPeriodEnd)) : 'No expiry date'}</div>
              </div>
            </div>
            <span class="status-text ${s.status === 'active' ? 'ok' : ''}">${escapeHTML(s.status)}</span>
          </div>`).join('')
        : '<p class="muted">No subscriptions yet. Browse plans to get started.</p>'}
    </div>
    <div class="section-bar">
      <div>
        <h2>Unlocked benefits</h2>
        <p class="muted">Effective entitlements shared across Bansify apps.</p>
      </div>
    </div>
    <div class="panel">
      ${keys.length
        ? keys.map(([k, v]) => `<div class="summary-row"><code>${escapeHTML(k)}</code><strong class="tabular">${escapeHTML(JSON.stringify(v))}</strong></div>`).join('')
        : '<p class="muted">No benefits unlocked yet.</p>'}
    </div>`;
}

async function benefitsView(version) {
  setNav('benefits');
  setPageHeader('verified', 'mint', 'Unlocked benefits', 'Active entitlements synced across Drive, Accounts and Plus');
  view.innerHTML = '<div class="notice">Loading your benefits…</div>';

  const ent = await api('/api/v1/me/entitlements');
  if (version !== renderVersion) return;
  if (ent.status === 401) {
    view.innerHTML = signInPanel();
    return;
  }
  if (!ent.ok) {
    view.innerHTML = fail('Could not load your unlocked benefits. Please try again.');
    return;
  }

  const keys = Object.entries(ent.body.entitlements || {});
  view.innerHTML = `<div class="panel">
    ${keys.length
      ? keys.map(([k, v]) => `<div class="list-row">
          <div class="list-row-left">
            <span class="seal seal-mint seal-sm" aria-hidden="true">
              <span class="material-symbols-outlined">verified</span>
            </span>
            <div>
              <div class="list-row-title"><code>${escapeHTML(k)}</code></div>
              <div class="list-row-meta">Active entitlement</div>
            </div>
          </div>
          <strong class="tabular">${escapeHTML(JSON.stringify(v))}</strong>
        </div>`).join('')
      : '<p class="muted">No benefits unlocked yet. Choose a plan to unlock extra Drive storage, Verified badge or Bansify Plus.</p><div class="panel-actions"><a class="primary-btn" href="#/plans">Explore plans</a></div>'}
  </div>`;
}

async function billingView(version) {
  setNav('billing');
  setPageHeader('receipt_long', 'cyan', 'Billing & invoices', 'Payment methods and captured Razorpay receipts');

  view.innerHTML = `
    <section class="featured-card">
      <div class="featured-body">
        <div class="featured-top">
          <span class="seal seal-cyan seal-sm" aria-hidden="true">
            <span class="material-symbols-outlined">credit_card</span>
          </span>
          <h2>Saved payment methods</h2>
        </div>
        <p>Cards and UPI mandates are handled securely by Razorpay at checkout. No card details are stored on Bansify servers.</p>
      </div>
      <a class="tonal-btn" href="#/plans">Plans</a>
    </section>
    <div class="section-bar">
      <div>
        <h2>Billing history</h2>
        <p class="muted">Recent captured payments for your account.</p>
      </div>
    </div>
    <div id="history" class="panel"><p class="muted">Loading payments…</p></div>`;

  const result = await api('/api/v1/me/payments');
  if (version !== renderVersion) return;
  const box = document.querySelector('#history');
  if (!box) return;
  if (result.status === 401) {
    box.innerHTML = `<p class="muted">Sign in to view your payment history and receipts.</p><div class="panel-actions"><a class="primary-btn" href="${signin()}">Sign in with Bansify</a></div>`;
    return;
  }
  const rows = result.ok ? (result.body.payments || []) : [];
  box.innerHTML = rows.length
    ? rows.map(p => `<div class="list-row">
        <div class="list-row-left">
          <span class="seal seal-blue seal-sm" aria-hidden="true">
            <span class="material-symbols-outlined">receipt_long</span>
          </span>
          <div>
            <div class="list-row-title tabular">${money(p.amountPaise)}</div>
            <div class="list-row-meta">${escapeHTML(when(p.createdAt))} · <code>${escapeHTML(p.providerPaymentId || p.id)}</code></div>
          </div>
        </div>
        <span class="status-text ${p.status === 'captured' ? 'ok' : ''}">${escapeHTML(p.status)}</span>
      </div>`).join('')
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
    theme: { color: '#4B46C8' },
    handler: async response => {
      view.innerHTML = '<div class="notice">Verifying your payment…</div>';
      const verified = await api('/api/v1/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        }),
      });
      if (verified.ok) {
        location.hash = '#/paid?order=' + encodeURIComponent(orderId);
        return;
      }
      view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>
        <div class="panel">
          ${fail('Your payment reached Razorpay but is still being confirmed. It will activate automatically in a minute.')}
          <p class="muted" style="margin-top:12px">Reference: <code>${escapeHTML(response.razorpay_payment_id)}</code></p>
          <div class="panel-actions"><a class="primary-btn" href="#/account">Check my account</a></div>
        </div>`;
    },
    modal: {
      ondismiss: () => {
        if (version !== renderVersion) return;
        view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>
          <div class="panel">
            <h3>Checkout closed</h3>
            <p class="muted">No money was taken. You can retry checkout whenever you are ready.</p>
            <div class="panel-actions"><button type="button" class="primary-btn" data-price="${escapeHTML(checkout.priceId || '')}" id="retry-checkout">Try again</button></div>
          </div>`;
      },
    },
  });
  rzp.on('payment.failed', response => {
    const reason = response?.error?.description || 'The payment could not be completed.';
    view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>
      <div class="panel">
        ${fail(reason)}
        <p class="muted" style="margin-top:12px">No money was taken. You can try again with another payment method.</p>
      </div>`;
  });
  rzp.open();
}

async function checkoutView(price, version) {
  setNav('plans');
  setPageHeader('shopping_bag', 'peach', 'Checkout', 'Preparing your order securely');
  view.innerHTML = '<div class="notice">Starting checkout…</div>';

  const result = await api('/api/v1/checkout', { method: 'POST', body: JSON.stringify({ priceId: price }) });
  if (version !== renderVersion) return;
  if (result.status === 401) {
    view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>${signInPanel()}`;
    return;
  }
  if (!result.ok) {
    const code = result.body?.error || '';
    const text = code === 'provider_not_configured' || code === 'provider_disabled' || code === 'provider_unavailable'
      ? 'Payments are not switched on yet. No money was taken.'
      : 'Checkout is not available right now. No payment was taken.';
    view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>${fail(text)}`;
    return;
  }
  if (result.body.provider === 'razorpay' && result.body.checkout) {
    const payload = { ...result.body.checkout, priceId: price };
    try {
      await openRazorpay(payload, result.body.order.id, version);
    } catch (error) {
      view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>${fail(error.message || 'Checkout could not start.')}`;
    }
    return;
  }
  if (result.body.checkoutUrl) {
    location.href = result.body.checkoutUrl;
    return;
  }
  view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>${fail('Checkout is not available right now. No payment was taken.')}`;
}

function payView(params) {
  setNav('plans');
  setPageHeader('payments', 'peach', 'Checkout · Payment', 'Test mode payment confirmation');
  const id = params.get('order');
  const amount = Number(params.get('amount') || 0);
  const name = params.get('name') || 'Your selection';

  view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>
    <div class="stack">
      <div class="notice">Test mode: no money moves and no card details are collected.</div>
      <div class="panel">
        <p class="muted">Order summary</p>
        <h2 style="margin-top:4px">${escapeHTML(name)}</h2>
        <p class="muted"><code>${escapeHTML(id || 'Unknown order')}</code></p>
        <div class="summary-row" style="margin-top:12px">
          <span>Total</span>
          <strong class="tabular">${money(amount)}${escapeHTML(interval(params.get('interval')))}</strong>
        </div>
        <div class="panel-actions">
          <button type="button" id="pay" class="primary-btn">Complete test payment</button>
        </div>
      </div>
      <div id="result"></div>
    </div>`;

  const payBtn = document.querySelector('#pay');
  if (payBtn) {
    payBtn.onclick = async e => {
      e.currentTarget.disabled = true;
      const r = await api('/api/v1/mock/pay', { method: 'POST', body: JSON.stringify({ orderId: id }) });
      if (r.status === 401) {
        location.href = signin();
        return;
      }
      document.querySelector('#result').innerHTML = r.ok
        ? '<div class="notice">Payment simulated successfully. <a href="#/account" style="color:var(--bansify-primary);font-weight:600">View your account →</a></div>'
        : fail('Could not complete test payment. Please try again.');
      e.currentTarget.disabled = false;
    };
  }
}

/** Return page: shows activation, then reflects the subscription the webhook granted. */
async function paidView(params, version) {
  setNav('account');
  setPageHeader('check_circle', 'mint', 'Payment received', 'Activating your subscription and entitlements');
  const orderId = params.get('order') || '';

  view.innerHTML = `<div class="panel">
    <h3>Activating your plan…</h3>
    <p class="muted">This usually takes a few seconds.</p>
    ${orderId ? `<p class="muted" style="margin-top:8px">Reference: <code>${escapeHTML(orderId)}</code></p>` : ''}
  </div>`;

  for (let attempt = 0; attempt < 5; attempt++) {
    const [subs, ent] = await Promise.all([api('/api/v1/me/subscriptions'), api('/api/v1/me/entitlements')]);
    if (version !== renderVersion) return;
    const active = (subs.body?.subscriptions || []).find(s => s.status === 'active' && (!s.currentPeriodEnd || s.currentPeriodEnd > Date.now()));
    if (subs.ok && active) {
      const keys = Object.entries(ent.body?.entitlements || {});
      setPageHeader('verified', 'mint', "You're all set", 'Your plan and benefits are now active');
      view.innerHTML = `<div class="panel">
        <h3>${escapeHTML(active.productName || 'Your plan')} is active</h3>
        <p class="muted">${active.currentPeriodEnd ? 'Access until ' + escapeHTML(when(active.currentPeriodEnd)) : 'Your plan is active.'}</p>
        ${keys.length ? `<div style="margin-top:14px">${keys.map(([k, v]) => `<div class="summary-row"><code>${escapeHTML(k)}</code><strong class="tabular">${escapeHTML(JSON.stringify(v))}</strong></div>`).join('')}</div>` : ''}
        <div class="panel-actions"><a class="primary-btn" href="#/account">View your account</a></div>
      </div>`;
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
    if (version !== renderVersion) return;
  }

  view.innerHTML = `<div class="panel">
    <h3>Still activating</h3>
    <p class="muted">Razorpay confirmed your payment. Your plan will appear here automatically — no need to pay again.</p>
    <div class="panel-actions"><a class="primary-btn" href="#/account">Check my account</a></div>
  </div>`;
}

/* ── Router & Events ────────────────────────────────────────────────────── */

function route() {
  const version = ++renderVersion;
  const [path, query = ''] = location.hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(query);
  if (path === '/plans') return homeView(version, 'plans');
  if (path === '/account') return accountView(version);
  if (path === '/benefits') return benefitsView(version);
  if (path === '/billing') return billingView(version);
  if (path === '/checkout' && params.get('price')) return checkoutView(params.get('price'), version);
  if (path === '/pay') return payView(params);
  if (path === '/paid') return paidView(params, version);
  return homeView(version, 'home');
}

view.addEventListener('click', e => {
  const f = e.target.closest('[data-filter]');
  if (f) {
    filter = f.dataset.filter;
    view.querySelectorAll('[data-filter]').forEach(x => x.classList.toggle('active', x.dataset.filter === filter));
    const cardsEl = document.querySelector('#cards');
    if (cardsEl) cardsEl.innerHTML = renderProductCards();
    return;
  }
  const retry = e.target.closest('#retry-checkout');
  if (retry && retry.dataset.price) {
    location.hash = '#/checkout?price=' + encodeURIComponent(retry.dataset.price);
    return;
  }
  const p = e.target.closest('[data-price]');
  if (p) {
    location.hash = '#/checkout?price=' + encodeURIComponent(p.dataset.price);
  }
});

search.addEventListener('input', () => {
  const el = document.querySelector('#cards');
  if (el) {
    el.innerHTML = renderProductCards();
  } else if (search.value.trim()) {
    location.hash = '#/plans';
  }
});

window.addEventListener('hashchange', route);
syncSessionProfile();
route();

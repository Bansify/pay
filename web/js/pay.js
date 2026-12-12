const view = document.querySelector('#view');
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
let currentPlusProduct = null;
let selectedPriceId = null;
let activeProductCodes = new Set();
let renderVersion = 0;
let previewCustomName = '';
let previewCompareMode = 'both';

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
  const previewMount = document.querySelector('#profile-compare-mount');
  if (previewMount) previewMount.innerHTML = renderProfilePreviewCardsHTML();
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
const when = ms => new Date(Number(ms)).toLocaleDateString('en-IN', { dateStyle: 'medium' });

function monthsOf(intervalType, intervalCount = 1) {
  const count = Math.max(1, Math.trunc(Number(intervalCount) || 1));
  if (intervalType === 'year') return count * 12;
  if (intervalType === 'month') return count;
  return 0;
}

function durationTitle(intervalType, intervalCount = 1) {
  const months = monthsOf(intervalType, intervalCount);
  if (months === 12) return '12 Months';
  if (months === 1) return '1 Month';
  if (months > 1) return `${months} Months`;
  return 'One-time';
}

function durationShort(intervalType, intervalCount = 1) {
  const months = monthsOf(intervalType, intervalCount);
  if (months === 12) return '/year';
  if (months === 1) return '/month';
  if (months > 1) return `/${months} months`;
  if (intervalType === 'once') return ' once';
  return '';
}

function billingNote(intervalType, intervalCount = 1) {
  const months = monthsOf(intervalType, intervalCount);
  if (months === 12) return 'Full year access · single payment';
  if (months === 1) return 'Flexible month-to-month access';
  if (months > 1) return `${months} months access · single payment`;
  return 'Single one-time payment';
}

const ENTITLEMENT_INFO = {
  'bansify.plus': {
    title: 'Bansify Plus membership',
    app: 'All Bansify apps',
    icon: 'auto_awesome',
    tone: 'peach',
    format: () => 'Active',
  },
  'accounts.verified_badge': {
    title: 'Verified blue badge',
    app: 'Bansify Accounts',
    icon: 'verified',
    tone: 'blue',
    format: () => 'Enabled',
  },
  'drive.storage.extra_gb': {
    title: 'Extra Drive storage',
    app: 'Bansify Drive',
    icon: 'cloud',
    tone: 'mint',
    format: v => `+${v} GB`,
  },
};

function describeEntitlement(key, value) {
  const info = ENTITLEMENT_INFO[key];
  if (info) {
    return {
      title: info.title,
      app: info.app,
      icon: info.icon,
      tone: info.tone,
      displayValue: info.format(value),
    };
  }
  return {
    title: key,
    app: 'Bansify service',
    icon: 'verified',
    tone: 'mint',
    displayValue: JSON.stringify(value),
  };
}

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

function statePanel(icon, tone, title, description, actionHTML = '') {
  return `<div class="panel state-panel">
    <span class="seal seal-${tone} seal-md" aria-hidden="true">
      <span class="material-symbols-outlined">${icon}</span>
    </span>
    <div class="state-panel-body">
      <h3>${escapeHTML(title)}</h3>
      <p class="muted">${escapeHTML(description)}</p>
      ${actionHTML ? `<div class="panel-actions">${actionHTML}</div>` : ''}
    </div>
  </div>`;
}

const signInPanel = (contextText = 'Use your Bansify account to manage your Bansify Plus membership, unlocked benefits and receipts.') =>
  statePanel('lock', 'purple', 'Sign in to continue', contextText, `<a class="primary-btn" href="${signin()}">Sign in with Bansify</a>`);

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

/* ── Unified Bansify Plus Interactive Picker & App Breakdown ────────────── */

function getSortedPlusPrices(plusProduct) {
  return [...(plusProduct?.prices || [])].sort(
    (a, b) => monthsOf(a.interval, a.intervalCount) - monthsOf(b.interval, b.intervalCount)
  );
}

function ensureSelectedPrice(plusProduct) {
  const prices = getSortedPlusPrices(plusProduct);
  if (!prices.length) return null;
  if (selectedPriceId && prices.some(p => p.id === selectedPriceId)) {
    return prices.find(p => p.id === selectedPriceId);
  }
  // Default to the best-value (longest) duration
  const best = prices[prices.length - 1];
  selectedPriceId = best.id;
  return best;
}

function renderPlanPickerHTML(plusProduct) {
  const prices = getSortedPlusPrices(plusProduct);
  if (!prices.length) {
    return '<div class="notice">Plans are temporarily unavailable.</div>';
  }

  const chosen = ensureSelectedPrice(plusProduct);
  const baseMonthly = prices.find(p => monthsOf(p.interval, p.intervalCount) === 1)?.amountPaise || 0;
  const maxMonths = Math.max(...prices.map(p => monthsOf(p.interval, p.intervalCount)));
  const isOwned = activeProductCodes.has(plusProduct.code);

  const cardsHTML = prices.map(price => {
    const months = monthsOf(price.interval, price.intervalCount);
    const isBest = months === maxMonths && prices.length > 1;
    const isSelected = chosen && chosen.id === price.id;
    const perMonthPaise = months > 0 ? Math.round(price.amountPaise / months) : price.amountPaise;
    const savePaise = baseMonthly > 0 && months > 1 ? Math.max(0, baseMonthly * months - price.amountPaise) : 0;
    const savePct = baseMonthly > 0 && months > 1 ? Math.max(0, Math.round((savePaise / (baseMonthly * months)) * 100)) : 0;

    const sealTone = isBest ? 'peach' : months >= 3 ? 'mint' : 'blue';
    const sealIcon = isBest ? 'workspace_premium' : months >= 3 ? 'date_range' : 'calendar_today';
    const tagLabel = isBest
      ? (savePct ? `Best value · Save ${savePct}%` : 'Best value')
      : savePct
        ? `Save ${savePct}%`
        : 'Monthly';
    const title = durationTitle(price.interval, price.intervalCount);

    return `<button type="button" class="tile-card tier-card ${isSelected ? 'is-selected' : ''}" data-select-price="${escapeHTML(price.id)}" aria-pressed="${isSelected ? 'true' : 'false'}">
      <div class="tile-top">
        <span class="seal seal-${sealTone} seal-md" aria-hidden="true">
          <span class="material-symbols-outlined">${sealIcon}</span>
        </span>
        <span class="tier-radio" aria-hidden="true">
          <span class="material-symbols-outlined">check</span>
        </span>
      </div>
      <div>
        <div class="tile-kind ${savePct || isBest ? 'tier-savings' : ''}" style="padding-top:0;margin-bottom:4px">${escapeHTML(tagLabel)}</div>
        <h3>${escapeHTML(title)}</h3>
        <p class="tile-desc">${escapeHTML(billingNote(price.interval, price.intervalCount))}</p>
      </div>
      <div class="plan-footer">
        <div class="price-row">${money(price.amountPaise)}<small>${escapeHTML(durationShort(price.interval, price.intervalCount))}</small></div>
        <div class="tier-rate">${months > 1 ? `${money(perMonthPaise)}/mo · Save ${money(savePaise)}` : `${money(price.amountPaise)}/mo standard`}</div>
      </div>
    </button>`;
  }).join('');

  const chosenMonths = monthsOf(chosen.interval, chosen.intervalCount);
  const chosenPerMo = chosenMonths > 0 ? Math.round(chosen.amountPaise / chosenMonths) : chosen.amountPaise;
  const chosenSave = baseMonthly > 0 && chosenMonths > 1 ? Math.max(0, baseMonthly * chosenMonths - chosen.amountPaise) : 0;
  const ctaLabel = isOwned
    ? `Extend ${durationTitle(chosen.interval, chosen.intervalCount)} · ${money(chosen.amountPaise)}`
    : `Get Bansify Plus · ${money(chosen.amountPaise)}`;

  const summaryMeta = [
    `${durationTitle(chosen.interval, chosen.intervalCount)} access`,
    chosenMonths > 1 ? `${money(chosenPerMo)}/mo effective` : 'Pay monthly',
    chosenSave > 0 ? `You save ${money(chosenSave)}` : 'UPI, cards & netbanking via Razorpay',
  ].join(' · ');

  return `
    <div class="card-grid plans-grid">${cardsHTML}</div>
    <div class="checkout-bar">
      <div class="checkout-bar-info">
        <div class="checkout-bar-title">Bansify Plus · ${escapeHTML(durationTitle(chosen.interval, chosen.intervalCount))}</div>
        <div class="checkout-bar-meta">${escapeHTML(summaryMeta)}</div>
      </div>
      <button type="button" class="primary-btn" data-price="${escapeHTML(chosen.id)}">${escapeHTML(ctaLabel)}</button>
    </div>`;
}

function getPreviewIdentity() {
  const user = session && session.user ? session.user : null;
  const typed = previewCustomName.trim();
  const sessionName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || user.username || ''
    : '';
  const name = typed || sessionName || 'Your Name';
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20) || 'you';
  const handle = typed
    ? `${slug}@bansify.com`
    : (user && (user.email || (user.username ? `@${user.username}` : ''))) || 'you@bansify.com';
  const initial = name.slice(0, 1).toUpperCase() || 'B';
  const rawAvatar = !typed && user ? (user.avatar_url || user.avatar || user.picture || '') : '';
  const avatarUrl = typeof rawAvatar === 'string' && /^https:\/\//i.test(rawAvatar) ? rawAvatar : '';
  return { name, handle, initial, avatarUrl, isSignedIn: Boolean(user && !typed) };
}

function renderAvatarCoreHTML(identity) {
  if (identity.avatarUrl) {
    return `<div class="preview-avatar-core"><img src="${escapeHTML(identity.avatarUrl)}" alt="${escapeHTML(identity.name)}" referrerpolicy="no-referrer" /></div>`;
  }
  return `<div class="preview-avatar-core" aria-hidden="true">${escapeHTML(identity.initial)}</div>`;
}

function renderProfilePreviewCardsHTML() {
  const identity = getPreviewIdentity();
  const single = previewCompareMode !== 'both';
  const showFree = previewCompareMode === 'both' || previewCompareMode === 'free';
  const showPlus = previewCompareMode === 'both' || previewCompareMode === 'plus';

  const freeCard = showFree ? `
    <article class="mock-profile-card">
      <div class="mock-profile-label">
        <span>Before · Free account</span>
        <span>Standard</span>
      </div>
      <div class="mock-profile-main">
        <div class="preview-avatar-wrap">
          ${renderAvatarCoreHTML(identity)}
        </div>
        <div class="mock-profile-identity">
          <div class="mock-profile-name-row">
            <span class="mock-profile-name">${escapeHTML(identity.name)}</span>
          </div>
          <div class="mock-profile-handle">${escapeHTML(identity.handle)}</div>
        </div>
      </div>
      <div class="quota-box">
        <div class="quota-head">
          <span>Bansify Drive storage</span>
          <strong>Base free quota</strong>
        </div>
        <div class="quota-track" aria-hidden="true">
          <div class="quota-fill" style="width:24%"></div>
        </div>
      </div>
      <div class="mock-profile-foot">Plain avatar · No verified blue badge</div>
    </article>` : '';

  const plusCard = showPlus ? `
    <article class="mock-profile-card is-plus">
      <div class="mock-profile-label">
        <strong>After · Bansify Plus</strong>
        <span>Verified · Ring active</span>
      </div>
      <div class="mock-profile-main">
        <div class="preview-avatar-wrap">
          <span class="plus-ring" aria-hidden="true"></span>
          ${renderAvatarCoreHTML(identity)}
        </div>
        <div class="mock-profile-identity">
          <div class="mock-profile-name-row">
            <span class="mock-profile-name">${escapeHTML(identity.name)}</span>
            <span class="material-symbols-outlined verified-tick" title="Verified Bansify account" aria-label="Verified">verified</span>
          </div>
          <div class="mock-profile-handle">${escapeHTML(identity.handle)} · Bansify Plus</div>
        </div>
      </div>
      <div class="quota-box">
        <div class="quota-head">
          <span>Bansify Drive storage</span>
          <strong>+100 GB unlocked</strong>
        </div>
        <div class="quota-track" aria-hidden="true">
          <div class="quota-fill" style="width:92%"></div>
        </div>
      </div>
      <div class="mock-profile-foot">Animated Plus ring &amp; blue tick across Accounts, Mail &amp; Drive</div>
    </article>` : '';

  return `<div class="profile-compare-grid ${single ? 'single-mode' : ''}">${freeCard}${plusCard}</div>`;
}

function liveProfileSectionHTML() {
  const modeButtons = [
    { id: 'both', label: 'Side-by-side' },
    { id: 'free', label: 'Free' },
    { id: 'plus', label: 'Bansify Plus' },
  ].map(m => `<button type="button" class="filter-tab ${previewCompareMode === m.id ? 'active' : ''}" data-preview-mode="${m.id}" aria-pressed="${previewCompareMode === m.id ? 'true' : 'false'}">${m.label}</button>`).join('');

  return `
    <div class="section-bar">
      <div>
        <h2>Live preview of your profile</h2>
        <p class="muted">Compare how your profile looks on Free vs Bansify Plus with the avatar ring and verified blue badge.</p>
      </div>
    </div>
    <div class="preview-controls">
      <label class="preview-name-input" aria-label="Preview your name">
        <span class="material-symbols-outlined" aria-hidden="true">person</span>
        <input id="preview-name-field" type="text" maxlength="32" autocomplete="off" placeholder="Try with your name…" value="${escapeHTML(previewCustomName)}" />
      </label>
      <div class="filter-group" role="group" aria-label="Comparison view">
        ${modeButtons}
      </div>
    </div>
    <div id="profile-compare-mount">${renderProfilePreviewCardsHTML()}</div>`;
}

function whereItWorksHTML() {
  return `
    <div class="section-bar">
      <div>
        <h2>What you get &amp; where it works</h2>
        <p class="muted">Every Bansify Plus benefit unlocks automatically across your Bansify apps — no separate purchases.</p>
      </div>
    </div>
    <div class="apps-benefit-grid">
      <article class="app-benefit-card">
        <div class="app-benefit-head">
          <span class="seal seal-blue seal-md" aria-hidden="true">
            <span class="material-symbols-outlined">verified</span>
          </span>
          <div>
            <div class="app-benefit-app">Bansify Accounts</div>
            <h3>Verified blue badge</h3>
          </div>
        </div>
        <p>Shows a verified blue tick next to your profile across Bansify Accounts and connected apps so people know it is really you.</p>
        <div class="app-benefit-foot">accounts.bansify.com · Synced automatically</div>
      </article>

      <article class="app-benefit-card">
        <div class="app-benefit-head">
          <span class="seal seal-mint seal-md" aria-hidden="true">
            <span class="material-symbols-outlined">cloud</span>
          </span>
          <div>
            <div class="app-benefit-app">Bansify Drive</div>
            <h3>+100 GB extra storage</h3>
          </div>
        </div>
        <p>Adds 100 GB of extra cloud storage directly on top of your free quota for documents, photos, videos and backups.</p>
        <div class="app-benefit-foot">drive.bansify.com · Instant quota upgrade</div>
      </article>

      <article class="app-benefit-card">
        <div class="app-benefit-head">
          <span class="seal seal-purple seal-md" aria-hidden="true">
            <span class="material-symbols-outlined">mail</span>
          </span>
          <div>
            <div class="app-benefit-app">Bansify Mail &amp; Cloud</div>
            <h3>Shared account storage</h3>
          </div>
        </div>
        <p>Your expanded storage pool keeps attachments and messages flowing smoothly without running into tight space limits.</p>
        <div class="app-benefit-foot">mail.bansify.com · Uses your Bansify quota</div>
      </article>

      <article class="app-benefit-card">
        <div class="app-benefit-head">
          <span class="seal seal-peach seal-md" aria-hidden="true">
            <span class="material-symbols-outlined">auto_awesome</span>
          </span>
          <div>
            <div class="app-benefit-app">Whole Bansify Ecosystem</div>
            <h3>One pass for all Plus perks</h3>
          </div>
        </div>
        <p>One unified Plus status across Mail, Drive, Accounts and upcoming features in AI, Meet, Store and GitPlus.</p>
        <div class="app-benefit-foot">All Bansify apps · Single simple renewal</div>
      </article>
    </div>`;
}

function compareTableHTML() {
  return `
    <div class="section-bar">
      <div>
        <h2>Free vs Bansify Plus</h2>
        <p class="muted">See exactly what upgrades when you activate Bansify Plus.</p>
      </div>
    </div>
    <div class="panel compare-panel">
      <div class="compare-row compare-head">
        <span>Benefit</span>
        <span>Free</span>
        <span>Bansify Plus</span>
      </div>
      <div class="compare-row">
        <span class="compare-feature">Profile verification</span>
        <span class="compare-free">Standard</span>
        <span class="compare-plus"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span> Verified blue tick</span>
      </div>
      <div class="compare-row">
        <span class="compare-feature">Bansify Drive storage</span>
        <span class="compare-free">Base quota</span>
        <span class="compare-plus"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span> +100 GB extra</span>
      </div>
      <div class="compare-row">
        <span class="compare-feature">Ecosystem Plus tier</span>
        <span class="compare-free">—</span>
        <span class="compare-plus"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span> Active across all apps</span>
      </div>
      <div class="compare-row">
        <span class="compare-feature">Billing &amp; renewal</span>
        <span class="compare-free">Free forever</span>
        <span class="compare-plus"><span class="material-symbols-outlined" aria-hidden="true">check_circle</span> From ₹20.75/mo (annual)</span>
      </div>
    </div>`;
}

function howItWorksHTML() {
  return `
    <div class="section-bar">
      <div>
        <h2>How activation works</h2>
        <p class="muted">Takes less than a minute — nothing to configure manually.</p>
      </div>
    </div>
    <div class="steps-grid">
      <div class="step-card">
        <span class="step-num">01</span>
        <h3>Pick a duration</h3>
        <p>Choose 1 month (₹29), 3 months (₹79), or 12 months (₹249). Every option unlocks the full Plus bundle.</p>
      </div>
      <div class="step-card">
        <span class="step-num">02</span>
        <h3>Pay securely</h3>
        <p>Complete payment with UPI, cards or netbanking on Razorpay. Bansify never stores your card details.</p>
      </div>
      <div class="step-card">
        <span class="step-num">03</span>
        <h3>Unlocked everywhere</h3>
        <p>Your blue tick, +100 GB Drive space and Plus status sync automatically to your Bansify account.</p>
      </div>
    </div>`;
}

/* ── Views ──────────────────────────────────────────────────────────────── */

async function homeView(version, mode = 'home') {
  const isPlansPage = mode === 'plans';
  setNav(isPlansPage ? 'plans' : 'home');
  if (isPlansPage) {
    setPageHeader('workspace_premium', 'peach', 'Bansify Plus', 'One unified membership for every Bansify app — starting at ₹29');
  } else {
    setPageHeader('home', 'blue', 'Home', 'Your Bansify Plus membership, included app benefits and billing');
  }

  view.innerHTML = '<div class="notice">Loading Bansify Plus…</div>';
  const [catalog, sub] = await Promise.all([api('/api/v1/products'), api('/api/v1/me/subscriptions')]);
  if (version !== renderVersion) return;
  if (!catalog.ok) {
    view.innerHTML = fail('Plans are temporarily unavailable. Please try again later.');
    return;
  }

  products = catalog.body.products || [];
  currentPlusProduct = products.find(p => p.code === 'bansify_plus') || products[0] || null;
  const activeSubs = (sub.body?.subscriptions || []).filter(s => s.status === 'active' && (!s.currentPeriodEnd || s.currentPeriodEnd > Date.now()));
  activeProductCodes = new Set(activeSubs.map(s => s.productCode).filter(Boolean));
  const active = activeSubs[0] || null;

  const activeBanner = active ? `
    <section class="featured-card">
      <div class="featured-body">
        <div class="featured-top">
          <span class="seal seal-mint seal-sm" aria-hidden="true">
            <span class="material-symbols-outlined">verified_user</span>
          </span>
          <h2>${escapeHTML(active.productName || 'Bansify Plus')} is active</h2>
        </div>
        <p>${active.currentPeriodEnd
          ? 'Active until ' + escapeHTML(when(active.currentPeriodEnd)) + ' · Verified badge, +100 GB Drive storage and Plus perks are live on your account.'
          : 'Your unified Bansify Plus membership is active across all Bansify services.'}</p>
      </div>
      <a class="tonal-btn" href="#/account">Manage</a>
    </section>` : '';

  const shortcutsSection = !isPlansPage ? `
    <div class="section-bar">
      <div>
        <h2>Quick access</h2>
        <p class="muted">Jump straight to your membership status, benefits or receipts.</p>
      </div>
    </div>
    <div class="card-grid shortcuts-grid">
      <a class="tile-card" href="#/account">
        <div class="tile-top">
          <span class="seal seal-purple seal-md" aria-hidden="true">
            <span class="material-symbols-outlined">subscriptions</span>
          </span>
          <span class="tile-arrow material-symbols-outlined" aria-hidden="true">arrow_forward</span>
        </div>
        <div>
          <h3>Subscriptions</h3>
          <p class="tile-desc">Active membership status and expiry date</p>
        </div>
      </a>
      <a class="tile-card" href="#/benefits">
        <div class="tile-top">
          <span class="seal seal-mint seal-md" aria-hidden="true">
            <span class="material-symbols-outlined">verified</span>
          </span>
          <span class="tile-arrow material-symbols-outlined" aria-hidden="true">arrow_forward</span>
        </div>
        <div>
          <h3>Unlocked benefits</h3>
          <p class="tile-desc">See live perks synced to Drive and Accounts</p>
        </div>
      </a>
      <a class="tile-card" href="#/billing">
        <div class="tile-top">
          <span class="seal seal-cyan seal-md" aria-hidden="true">
            <span class="material-symbols-outlined">receipt_long</span>
          </span>
          <span class="tile-arrow material-symbols-outlined" aria-hidden="true">arrow_forward</span>
        </div>
        <div>
          <h3>Billing &amp; invoices</h3>
          <p class="tile-desc">Payment methods and Razorpay receipts</p>
        </div>
      </a>
    </div>` : '';

  view.innerHTML = `${activeBanner}
    <div class="section-bar">
      <div>
        <h2>Choose your Bansify Plus duration</h2>
        <p class="muted">Tap any option below — all durations include the full ecosystem bundle.</p>
      </div>
    </div>
    <div id="plan-picker">${renderPlanPickerHTML(currentPlusProduct)}</div>
    ${liveProfileSectionHTML()}
    ${whereItWorksHTML()}
    ${compareTableHTML()}
    ${howItWorksHTML()}
    ${shortcutsSection}`;
}

async function accountView(version) {
  setNav('account');
  setPageHeader('subscriptions', 'purple', 'Subscriptions', 'Active Bansify Plus membership and renewal schedule');
  view.innerHTML = '<div class="notice">Loading your subscriptions…</div>';

  const [subs, ent] = await Promise.all([api('/api/v1/me/subscriptions'), api('/api/v1/me/entitlements')]);
  if (version !== renderVersion) return;
  if (subs.status === 401 || ent.status === 401) {
    view.innerHTML = signInPanel('Sign in with your Bansify account to view your active Bansify Plus membership and expiry date.');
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
        <h2>Your membership</h2>
        <p class="muted">Unified Bansify Plus status linked to your account.</p>
      </div>
      <a class="tonal-btn" href="#/plans">View durations</a>
    </div>
    ${rows.length
      ? `<div class="panel">${rows.map(s => `<div class="list-row">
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
        </div>`).join('')}</div>`
      : statePanel('subscriptions', 'purple', 'No active membership yet', 'Join Bansify Plus starting at ₹29/month to unlock Verified badge, +100 GB Drive storage and Plus across all apps.', '<a class="primary-btn" href="#/plans">View Bansify Plus</a>')}
    <div class="section-bar">
      <div>
        <h2>Unlocked benefits</h2>
        <p class="muted">Active entitlements synced across your Bansify apps.</p>
      </div>
    </div>
    <div class="panel">
      ${keys.length
        ? keys.map(([k, v]) => {
            const info = describeEntitlement(k, v);
            return `<div class="list-row">
              <div class="list-row-left">
                <span class="seal seal-${info.tone} seal-sm" aria-hidden="true">
                  <span class="material-symbols-outlined">${info.icon}</span>
                </span>
                <div>
                  <div class="list-row-title">${escapeHTML(info.title)}</div>
                  <div class="list-row-meta">${escapeHTML(info.app)} · <code>${escapeHTML(k)}</code></div>
                </div>
              </div>
              <span class="status-text ok tabular">${escapeHTML(info.displayValue)}</span>
            </div>`;
          }).join('')
        : '<p class="muted">No benefits unlocked yet.</p>'}
    </div>`;
}

async function benefitsView(version) {
  setNav('benefits');
  setPageHeader('verified', 'mint', 'Unlocked benefits', 'Live perks synced across Accounts, Drive and all Bansify apps');
  view.innerHTML = '<div class="notice">Loading your benefits…</div>';

  const ent = await api('/api/v1/me/entitlements');
  if (version !== renderVersion) return;
  if (ent.status === 401) {
    view.innerHTML = signInPanel('Sign in with your Bansify account to inspect entitlements synced across Drive and Accounts.');
    return;
  }
  if (!ent.ok) {
    view.innerHTML = fail('Could not load your unlocked benefits. Please try again.');
    return;
  }

  const keys = Object.entries(ent.body.entitlements || {});
  view.innerHTML = keys.length
    ? `<div class="panel">${keys.map(([k, v]) => {
        const info = describeEntitlement(k, v);
        return `<div class="list-row">
          <div class="list-row-left">
            <span class="seal seal-${info.tone} seal-sm" aria-hidden="true">
              <span class="material-symbols-outlined">${info.icon}</span>
            </span>
            <div>
              <div class="list-row-title">${escapeHTML(info.title)}</div>
              <div class="list-row-meta">${escapeHTML(info.app)} · <code>${escapeHTML(k)}</code></div>
            </div>
          </div>
          <span class="status-text ok tabular">${escapeHTML(info.displayValue)}</span>
        </div>`;
      }).join('')}</div>`
    : statePanel('verified', 'mint', 'No benefits unlocked yet', 'Activate Bansify Plus to unlock Verified badge in Accounts, +100 GB in Drive and Plus perks across all apps.', '<a class="primary-btn" href="#/plans">View Bansify Plus</a>');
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
        <p>UPI, cards and netbanking are handled securely by Razorpay at checkout. No card details are stored on Bansify servers.</p>
      </div>
      <a class="tonal-btn" href="#/plans">Bansify Plus</a>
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
    box.outerHTML = signInPanel('Sign in with your Bansify account to view captured payments and receipts.');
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
  setPageHeader('shopping_bag', 'peach', 'Checkout', 'Preparing your Bansify Plus order securely');
  view.innerHTML = '<div class="notice">Starting checkout…</div>';

  const result = await api('/api/v1/checkout', { method: 'POST', body: JSON.stringify({ priceId: price }) });
  if (version !== renderVersion) return;
  if (result.status === 401) {
    view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>${signInPanel('Sign in with your Bansify account to activate Bansify Plus.')}`;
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
  const name = params.get('name') || 'Bansify Plus';
  const intervalType = params.get('interval') || 'month';
  const intervalCount = Number(params.get('intervalCount') || 1);

  view.innerHTML = `<a class="back-link" href="#/"><span class="material-symbols-outlined">arrow_back</span> Back to Home</a>
    <div class="stack">
      <div class="notice">Test mode: no money moves and no card details are collected.</div>
      <div class="panel">
        <p class="muted">Order summary</p>
        <h2 style="margin-top:4px">${escapeHTML(name)} · ${escapeHTML(durationTitle(intervalType, intervalCount))}</h2>
        <p class="muted"><code>${escapeHTML(id || 'Unknown order')}</code></p>
        <div class="summary-row" style="margin-top:12px">
          <span>Total</span>
          <strong class="tabular">${money(amount)}${escapeHTML(durationShort(intervalType, intervalCount))}</strong>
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
  setPageHeader('check_circle', 'mint', 'Payment received', 'Activating your Bansify Plus membership');
  const orderId = params.get('order') || '';

  view.innerHTML = `<div class="panel">
    <h3>Activating your membership…</h3>
    <p class="muted">This usually takes a few seconds.</p>
    ${orderId ? `<p class="muted" style="margin-top:8px">Reference: <code>${escapeHTML(orderId)}</code></p>` : ''}
  </div>`;

  for (let attempt = 0; attempt < 5; attempt++) {
    const [subs, ent] = await Promise.all([api('/api/v1/me/subscriptions'), api('/api/v1/me/entitlements')]);
    if (version !== renderVersion) return;
    const active = (subs.body?.subscriptions || []).find(s => s.status === 'active' && (!s.currentPeriodEnd || s.currentPeriodEnd > Date.now()));
    if (subs.ok && active) {
      const keys = Object.entries(ent.body?.entitlements || {});
      setPageHeader('verified', 'mint', "You're all set", 'Bansify Plus and all ecosystem benefits are active');
      view.innerHTML = `<div class="panel">
        <h3>${escapeHTML(active.productName || 'Bansify Plus')} is active</h3>
        <p class="muted">${active.currentPeriodEnd ? 'Access until ' + escapeHTML(when(active.currentPeriodEnd)) : 'Your plan is active.'}</p>
        ${keys.length ? `<div style="margin-top:14px">${keys.map(([k, v]) => {
          const info = describeEntitlement(k, v);
          return `<div class="summary-row"><span>${escapeHTML(info.title)} · <span class="muted">${escapeHTML(info.app)}</span></span><strong class="tabular">${escapeHTML(info.displayValue)}</strong></div>`;
        }).join('')}</div>` : ''}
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
  const selectCard = e.target.closest('[data-select-price]');
  if (selectCard && currentPlusProduct) {
    selectedPriceId = selectCard.dataset.selectPrice;
    const picker = document.querySelector('#plan-picker');
    if (picker) picker.innerHTML = renderPlanPickerHTML(currentPlusProduct);
    return;
  }
  const modeBtn = e.target.closest('[data-preview-mode]');
  if (modeBtn) {
    previewCompareMode = modeBtn.dataset.previewMode || 'both';
    view.querySelectorAll('[data-preview-mode]').forEach(btn => {
      const active = btn.dataset.previewMode === previewCompareMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const mount = document.querySelector('#profile-compare-mount');
    if (mount) mount.innerHTML = renderProfilePreviewCardsHTML();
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

view.addEventListener('input', e => {
  if (e.target && e.target.id === 'preview-name-field') {
    previewCustomName = e.target.value;
    const mount = document.querySelector('#profile-compare-mount');
    if (mount) mount.innerHTML = renderProfilePreviewCardsHTML();
  }
});

window.addEventListener('hashchange', route);
syncSessionProfile();
route();

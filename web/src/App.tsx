import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppPreferences, BansifySession, BansifyUser, NavKey, PageHeaderConfig, ProductsApiResponse } from './types';
import { ACCOUNTS_ORIGIN, api, isBansifyOrigin } from './lib/format';
import {
  applyPreferences,
  DEFAULT_PREFERENCES,
  loadPreferences,
  PREF_STORAGE_KEYS,
  savePreferences,
} from './lib/preferences';
import { AppShell } from './components/AppShell';
import { HomeView } from './views/HomeView';
import { AccountView, BenefitsView, BillingView } from './views/AccountViews';
import { CheckoutView, PaidReturnView, PayTestView } from './views/CheckoutViews';
import { SettingsView } from './views/SettingsView';
import { SearchView } from './views/SearchView';

const PREVIEW_USER: BansifyUser = {
  name: 'User Name',
  email: 'user@bansify.com',
  username: 'user',
};

function parseRoute(hash: string) {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  return { path, params: new URLSearchParams(query) };
}

function isDesktopViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 960px)').matches;
}

export function App() {
  const [hash, setHash] = useState(() => location.hash || '#/');
  const lastBeforeSettingsRef = useRef('#/');
  const lastBeforeSearchRef = useRef('#/');
  const [session, setSession] = useState<BansifySession>({ authenticated: false, user: null });
  const [widgetReady, setWidgetReady] = useState(false);
  const [paidActivated, setPaidActivated] = useState(false);
  const [hasPlus, setHasPlus] = useState(false);
  const [hasVerifiedBadge, setHasVerifiedBadge] = useState(false);
  const [freeOffer, setFreeOffer] = useState(false);

  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(() => {
    try {
      return localStorage.getItem(PREF_STORAGE_KEYS.rail) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    applyPreferences(prefs);
    savePreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    if (prefs.theme !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onSystemChange = () => applyPreferences(prefs);
    if (mq.addEventListener) {
      mq.addEventListener('change', onSystemChange);
      return () => mq.removeEventListener('change', onSystemChange);
    }
    mq.addListener(onSystemChange);
    return () => mq.removeListener(onSystemChange);
  }, [prefs]);

  useEffect(() => {
    document.body.classList.toggle('drawer-open', drawerOpen);
  }, [drawerOpen]);

  useEffect(() => {
    document.body.classList.toggle('sidebar-collapsed', railCollapsed);
    try {
      localStorage.setItem(PREF_STORAGE_KEYS.rail, railCollapsed ? '1' : '0');
    } catch {
      // ignore storage restrictions
    }
  }, [railCollapsed]);

  useEffect(() => {
    const onHashChange = () => {
      setHash(location.hash || '#/');
      setPaidActivated(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    const onBansifySession = (event: Event) => {
      const detail = (event as CustomEvent<BansifySession>).detail;
      setSession(detail || { authenticated: false, user: null });
    };

    window.addEventListener('hashchange', onHashChange);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('bansify-session', onBansifySession);

    return () => {
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('bansify-session', onBansifySession);
    };
  }, []);

  useEffect(() => {
    if (!isBansifyOrigin()) return;
    const widgetUrl = `${ACCOUNTS_ORIGIN}/widget/account-menu.js`;
    import(/* @vite-ignore */ widgetUrl)
      .then(() => setWidgetReady(true))
      .catch(() => {
        // keep fallback avatar link
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<ProductsApiResponse>('/api/v1/products').then(res => {
      if (cancelled || !res.ok) return;
      setFreeOffer(Boolean(res.body?.freeOffer));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!session.authenticated) {
      setHasPlus(false);
      setHasVerifiedBadge(false);
      return;
    }
    let cancelled = false;
    const headers: Record<string, string> = {};
    if (Number.isInteger(session.authuser) && Number(session.authuser) >= 0) {
      headers['x-bansify-authuser'] = String(session.authuser);
    }
    api<{ entitlements?: Record<string, unknown> }>('/api/v1/me/entitlements', { headers }).then(res => {
      if (cancelled) return;
      if (!res.ok) return;
      const ent = res.body?.entitlements || {};
      const badge = Boolean(ent['accounts.verified_badge']);
      const plus = Boolean(ent['bansify.plus']) || badge;
      setHasVerifiedBadge(badge);
      setHasPlus(plus);
    });
    return () => {
      cancelled = true;
    };
  }, [session.authenticated, session.authuser, paidActivated]);

  const navigate = useCallback((nextHash: string) => {
    location.hash = nextHash;
  }, []);

  useEffect(() => {
    const { path: currentPath } = parseRoute(hash);
    if (currentPath !== '/settings' && currentPath !== '/search') {
      lastBeforeSettingsRef.current = hash;
      lastBeforeSearchRef.current = hash;
    } else if (currentPath === '/settings') {
      lastBeforeSearchRef.current = hash;
    } else if (currentPath === '/search') {
      lastBeforeSettingsRef.current = hash;
    }
  }, [hash]);

  const handleToggleSettings = useCallback(() => {
    const { path: currentPath } = parseRoute(location.hash || '#/');
    if (currentPath === '/settings') {
      location.hash = lastBeforeSettingsRef.current || '#/';
    } else {
      lastBeforeSettingsRef.current = location.hash || '#/';
      location.hash = '#/settings';
    }
  }, []);

  const handleToggleSearch = useCallback(() => {
    const { path: currentPath } = parseRoute(location.hash || '#/');
    if (currentPath === '/search') {
      location.hash = lastBeforeSearchRef.current || '#/';
    } else {
      lastBeforeSearchRef.current = location.hash || '#/';
      location.hash = '#/search';
    }
  }, []);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleToggleSearch();
      }
    };
    document.addEventListener('keydown', onShortcut);
    return () => document.removeEventListener('keydown', onShortcut);
  }, [handleToggleSearch]);

  const handleUpdatePrefs = useCallback((patch: Partial<AppPreferences>) => {
    setPrefs(prev => ({ ...prev, ...patch }));
  }, []);

  const handleResetPrefs = useCallback(() => {
    setPrefs(DEFAULT_PREFERENCES);
  }, []);

  const handleOpenMenu = useCallback(() => {
    if (isDesktopViewport()) {
      setRailCollapsed(c => !c);
    } else {
      setDrawerOpen(open => !open);
    }
  }, []);

  const handleToggleDrawer = useCallback(() => {
    if (isDesktopViewport()) {
      setRailCollapsed(c => !c);
    } else {
      setDrawerOpen(false);
    }
  }, []);

  const handleCloseDrawer = useCallback(() => {
    if (!isDesktopViewport()) setDrawerOpen(false);
  }, []);

  const handlePaidActivated = useCallback(() => {
    setPaidActivated(true);
  }, []);

  const handleFreeOfferDetected = useCallback((isFree: boolean) => {
    setFreeOffer(isFree);
  }, []);

  const { path, params } = useMemo(() => parseRoute(hash), [hash]);
  const isPreviewEnv = !isBansifyOrigin();
  const displaySession: BansifySession =
    session.user || !isPreviewEnv
      ? session
      : { authenticated: false, user: PREVIEW_USER };
  const displayHasPlus = isPreviewEnv && !session.authenticated ? true : hasPlus;
  const displayHasVerifiedBadge = isPreviewEnv && !session.authenticated ? true : hasVerifiedBadge;

  let activeNav: NavKey = 'home';
  let header: PageHeaderConfig = {
    icon: 'home',
    tone: 'blue',
    title: 'Home',
    subtitle: 'Your Bansify Plus membership, included app benefits and billing',
  };
  let content = (
    <HomeView
      mode="home"
      session={displaySession}
      onNavigate={navigate}
      onFreeOfferDetected={handleFreeOfferDetected}
    />
  );

  if (path === '/plans') {
    activeNav = 'plans';
    header = {
      icon: 'workspace_premium',
      tone: 'peach',
      title: 'Bansify Plus',
      subtitle: freeOffer
        ? 'One unified membership for every Bansify app - FREE right now'
        : 'One unified membership for every Bansify app - starting at ₹29',
    };
    content = (
      <HomeView
        mode="plans"
        session={displaySession}
        onNavigate={navigate}
        onFreeOfferDetected={handleFreeOfferDetected}
      />
    );
  } else if (path === '/account') {
    activeNav = 'account';
    header = {
      icon: 'subscriptions',
      tone: 'purple',
      title: 'Subscriptions',
      subtitle: 'Active Bansify Plus membership and renewal schedule',
    };
    content = (
      <AccountView
        session={session}
        hasPlus={hasPlus}
        hasVerifiedBadge={hasVerifiedBadge}
        freeOffer={freeOffer}
      />
    );
  } else if (path === '/benefits') {
    activeNav = 'benefits';
    header = {
      icon: 'verified',
      tone: 'mint',
      title: 'Unlocked benefits',
      subtitle: 'Live perks synced across Accounts, Drive and all Bansify apps',
    };
    content = <BenefitsView session={session} />;
  } else if (path === '/billing') {
    activeNav = 'billing';
    header = {
      icon: 'receipt_long',
      tone: 'cyan',
      title: 'Billing & invoices',
      subtitle: freeOffer
        ? 'Free launch offer active - no payment collected'
        : 'Payment methods and captured Razorpay receipts',
    };
    content = <BillingView session={session} freeOffer={freeOffer} />;
  } else if (path === '/search') {
    activeNav = 'search';
    header = {
      icon: 'search',
      tone: 'blue',
      title: 'Search',
      subtitle: 'Find Bansify Plus plans, benefits, billing and settings',
    };
    content = (
      <SearchView
        onNavigate={navigate}
        onClose={handleToggleSearch}
        freeOffer={freeOffer}
      />
    );
  } else if (path === '/settings') {
    activeNav = 'settings';
    header = {
      icon: 'settings',
      tone: 'blue',
      title: 'Settings',
      subtitle: 'Theme, icon style, badge shape and display preferences',
    };
    content = (
      <SettingsView
        prefs={prefs}
        railCollapsed={railCollapsed}
        onUpdatePrefs={handleUpdatePrefs}
        onResetPrefs={handleResetPrefs}
        onSetRailCollapsed={setRailCollapsed}
      />
    );
  } else if (path === '/checkout' && params.get('price')) {
    activeNav = 'plans';
    header = {
      icon: 'shopping_bag',
      tone: 'peach',
      title: freeOffer ? 'Activate Free' : 'Checkout',
      subtitle: freeOffer
        ? 'Activating your free Bansify Plus launch membership'
        : 'Preparing your Bansify Plus order securely',
    };
    content = <CheckoutView priceId={params.get('price') || ''} onNavigate={navigate} />;
  } else if (path === '/pay') {
    activeNav = 'plans';
    header = {
      icon: 'payments',
      tone: 'peach',
      title: 'Checkout · Payment',
      subtitle: 'Test mode payment confirmation',
    };
    content = <PayTestView params={params} />;
  } else if (path === '/paid') {
    const isFree = params.get('free') === '1';
    const isAlready = params.get('already') === '1';
    activeNav = 'account';
    header = paidActivated || isFree
      ? {
          icon: 'verified',
          tone: 'mint',
          title: isAlready ? 'Already active' : "You're all set",
          subtitle: isFree
            ? 'Free launch offer activated - no payment charged'
            : 'Bansify Plus and all ecosystem benefits are active',
        }
      : {
          icon: 'check_circle',
          tone: 'mint',
          title: 'Payment received',
          subtitle: 'Activating your Bansify Plus membership',
        };
    content = (
      <PaidReturnView
        orderId={params.get('order') || ''}
        isFree={isFree}
        alreadyActive={isAlready}
        onActivated={handlePaidActivated}
      />
    );
  }

  return (
    <AppShell
      activeNav={activeNav}
      header={header}
      session={displaySession}
      hasPlus={displayHasPlus}
      hasVerifiedBadge={displayHasVerifiedBadge}
      widgetReady={widgetReady}
      drawerOpen={drawerOpen}
      onOpenMenu={handleOpenMenu}
      onToggleDrawer={handleToggleDrawer}
      onCloseDrawer={handleCloseDrawer}
      onToggleSearch={handleToggleSearch}
      onToggleSettings={handleToggleSettings}
    >
      {content}
    </AppShell>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BansifySession, NavKey, PageHeaderConfig } from './types';
import { ACCOUNTS_ORIGIN, isBansifyOrigin } from './lib/format';
import { AppShell } from './components/AppShell';
import { HomeView } from './views/HomeView';
import { AccountView, BenefitsView, BillingView } from './views/AccountViews';
import { CheckoutView, PaidReturnView, PayTestView } from './views/CheckoutViews';

function parseRoute(hash: string) {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  return { path, params: new URLSearchParams(query) };
}

function isDesktopViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 960px)').matches;
}

export function App() {
  const [hash, setHash] = useState(() => location.hash || '#/');
  const [session, setSession] = useState<BansifySession>({ authenticated: false, user: null });
  const [widgetReady, setWidgetReady] = useState(false);
  const [paidActivated, setPaidActivated] = useState(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    return attr === 'light' ? 'light' : 'dark';
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(() => {
    try {
      return localStorage.getItem('bansify-pay-rail') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F7F5FA' : '#121118');
    try {
      localStorage.setItem('bansify-pay-theme', theme);
    } catch {
      // ignore storage restrictions
    }
  }, [theme]);

  useEffect(() => {
    document.body.classList.toggle('drawer-open', drawerOpen);
  }, [drawerOpen]);

  useEffect(() => {
    document.body.classList.toggle('sidebar-collapsed', railCollapsed);
    try {
      localStorage.setItem('bansify-pay-rail', railCollapsed ? '1' : '0');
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

  const navigate = useCallback((nextHash: string) => {
    location.hash = nextHash;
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

  const { path, params } = useMemo(() => parseRoute(hash), [hash]);

  let activeNav: NavKey = 'home';
  let header: PageHeaderConfig = {
    icon: 'home',
    tone: 'blue',
    title: 'Home',
    subtitle: 'Your Bansify Plus membership, included app benefits and billing',
  };
  let content = <HomeView mode="home" session={session} onNavigate={navigate} />;

  if (path === '/plans') {
    activeNav = 'plans';
    header = {
      icon: 'workspace_premium',
      tone: 'peach',
      title: 'Bansify Plus',
      subtitle: 'One unified membership for every Bansify app - starting at ₹29',
    };
    content = <HomeView mode="plans" session={session} onNavigate={navigate} />;
  } else if (path === '/account') {
    activeNav = 'account';
    header = {
      icon: 'subscriptions',
      tone: 'purple',
      title: 'Subscriptions',
      subtitle: 'Active Bansify Plus membership and renewal schedule',
    };
    content = <AccountView session={session} />;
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
      subtitle: 'Payment methods and captured Razorpay receipts',
    };
    content = <BillingView session={session} />;
  } else if (path === '/checkout' && params.get('price')) {
    activeNav = 'plans';
    header = {
      icon: 'shopping_bag',
      tone: 'peach',
      title: 'Checkout',
      subtitle: 'Preparing your Bansify Plus order securely',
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
    activeNav = 'account';
    header = paidActivated
      ? {
          icon: 'verified',
          tone: 'mint',
          title: "You're all set",
          subtitle: 'Bansify Plus and all ecosystem benefits are active',
        }
      : {
          icon: 'check_circle',
          tone: 'mint',
          title: 'Payment received',
          subtitle: 'Activating your Bansify Plus membership',
        };
    content = <PaidReturnView orderId={params.get('order') || ''} onActivated={handlePaidActivated} />;
  }

  return (
    <AppShell
      activeNav={activeNav}
      header={header}
      session={session}
      theme={theme}
      widgetReady={widgetReady}
      drawerOpen={drawerOpen}
      onToggleTheme={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
      onOpenMenu={handleOpenMenu}
      onToggleDrawer={handleToggleDrawer}
      onCloseDrawer={handleCloseDrawer}
    >
      {content}
    </AppShell>
  );
}

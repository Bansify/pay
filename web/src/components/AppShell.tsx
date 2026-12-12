import React, { useEffect, useRef } from 'react';
import type { BansifySession, NavKey, PageHeaderConfig } from '../types';

interface AppShellProps {
  activeNav: NavKey;
  header: PageHeaderConfig;
  session: BansifySession;
  theme: 'dark' | 'light';
  widgetReady: boolean;
  drawerOpen: boolean;
  onToggleTheme: () => void;
  onOpenMenu: () => void;
  onToggleDrawer: () => void;
  onCloseDrawer: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ key: NavKey; href: string; icon: string; label: string }> = [
  { key: 'home', href: '#/', icon: 'home', label: 'Home' },
  { key: 'plans', href: '#/plans', icon: 'workspace_premium', label: 'Bansify Plus' },
  { key: 'account', href: '#/account', icon: 'subscriptions', label: 'Subscriptions' },
  { key: 'benefits', href: '#/benefits', icon: 'verified', label: 'Unlocked benefits' },
  { key: 'billing', href: '#/billing', icon: 'receipt_long', label: 'Billing & invoices' },
];

export function AppShell({
  activeNav,
  header,
  session,
  theme,
  widgetReady,
  drawerOpen,
  onToggleTheme,
  onOpenMenu,
  onToggleDrawer,
  onCloseDrawer,
  children,
}: AppShellProps) {
  const widgetHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = widgetHostRef.current;
    if (!host) return;
    if (!widgetReady) {
      host.innerHTML = '';
      return;
    }
    if (!host.querySelector('bansify-account-menu')) {
      const el = document.createElement('bansify-account-menu');
      el.setAttribute('size', '40');
      el.setAttribute('auto-sso', '');
      host.appendChild(el);
    }
  }, [widgetReady]);

  const user = session.user;
  const fullName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || user.username || 'Bansify Account'
    : 'Bansify Account';
  const emailText = user ? (user.email || user.username || 'Signed in') : 'Sign in to manage plans';
  const initial = (fullName || emailText || 'B').trim().slice(0, 1).toUpperCase() || 'B';
  const hideFallbackAvatar = widgetReady || Boolean(session.user);

  return (
    <>
      <div
        className="drawer-backdrop"
        aria-hidden={!drawerOpen}
        onClick={onCloseDrawer}
      />

      <div className="layout" id="app-layout">
        <aside className="drawer" id="drawer" aria-label="Bansify Pay navigation">
          <div className="drawer-head">
            <a className="drawer-brand" href="#/" onClick={onCloseDrawer}>
              <span className="seal seal-blue seal-md" aria-hidden="true">
                <span className="material-symbols-outlined">workspace_premium</span>
              </span>
              <span className="drawer-title">Bansify Pay</span>
            </a>
            <button
              type="button"
              className="icon-circle drawer-close"
              id="drawer-toggle"
              aria-label="Toggle navigation panel"
              onClick={onToggleDrawer}
            >
              <span className="material-symbols-outlined">chevron_left</span>
            </button>
          </div>

          <nav className="drawer-nav" aria-label="Primary navigation">
            {NAV_ITEMS.map(item => (
              <a
                key={item.key}
                className={`drawer-item ${activeNav === item.key ? 'active' : ''}`}
                href={item.href}
                data-nav={item.key}
                onClick={onCloseDrawer}
              >
                <span className="material-symbols-outlined">{item.icon}</span>
                <span className="drawer-label">{item.label}</span>
              </a>
            ))}
          </nav>

          <div className="drawer-footer">
            <div className="profile-card">
              <a className="profile-link" href="#/account" id="drawer-profile-link" onClick={onCloseDrawer}>
                <span className="seal seal-primary seal-sm" id="drawer-avatar" aria-hidden="true">
                  {initial}
                </span>
                <span className="profile-meta">
                  <span className="profile-name" id="drawer-name">{fullName}</span>
                  <span className="profile-email" id="drawer-email">{emailText}</span>
                </span>
              </a>
              <button
                type="button"
                className="icon-circle theme-toggle"
                id="theme-toggle"
                aria-label="Switch color theme"
                title="Switch theme"
                onClick={onToggleTheme}
              >
                <span className="material-symbols-outlined" id="theme-icon">
                  {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                </span>
              </button>
            </div>
          </div>
        </aside>

        <div className="workspace">
          <header className="topbar">
            <div className="topbar-inner">
              <div className="topbar-left">
                <button
                  type="button"
                  className="seal seal-surface seal-sm menu-trigger"
                  id="menu-open"
                  aria-label="Open navigation menu"
                  aria-controls="drawer"
                  aria-expanded={drawerOpen}
                  onClick={onOpenMenu}
                >
                  <span className="material-symbols-outlined">menu</span>
                </button>
                <a className="topbar-brand" href="#/">
                  <span className="topbar-name">Bansify Pay</span>
                </a>
              </div>
              <div className="topbar-right">
                <a
                  className="icon-circle topbar-action"
                  href="#/billing"
                  aria-label="Billing and invoices"
                  title="Billing & invoices"
                >
                  <span className="material-symbols-outlined">receipt_long</span>
                </a>
                {!hideFallbackAvatar && (
                  <a
                    className="seal seal-primary seal-sm avatar-trigger"
                    id="account-fallback"
                    href="#/account"
                    aria-label="Your account"
                  >
                    {initial}
                  </a>
                )}
                <div ref={widgetHostRef} style={{ display: widgetReady ? 'inline-flex' : 'none', alignItems: 'center' }} />
              </div>
            </div>
          </header>

          <section className="page-head" id="page-head" aria-live="polite">
            <span className={`seal seal-${header.tone} seal-lg`} id="page-icon" aria-hidden="true">
              <span className="material-symbols-outlined">{header.icon}</span>
            </span>
            <div className="page-head-text">
              <h1 id="page-title">{header.title}</h1>
              <p id="page-subtitle">{header.subtitle}</p>
            </div>
          </section>

          <main id="view" aria-live="polite">
            {children}
          </main>
        </div>
      </div>
    </>
  );
}

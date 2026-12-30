import React, { useEffect, useRef } from 'react';
import type { BansifySession, NavKey, PageHeaderConfig } from '../types';

interface AppShellProps {
  activeNav: NavKey;
  header: PageHeaderConfig;
  session: BansifySession;
  hasPlus: boolean;
  hasVerifiedBadge: boolean;
  widgetReady: boolean;
  drawerOpen: boolean;
  onOpenMenu: () => void;
  onToggleDrawer: () => void;
  onCloseDrawer: () => void;
  onToggleSearch: () => void;
  onToggleSettings: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ key: NavKey; href: string; icon: string; label: string }> = [
  { key: 'home', href: '#/', icon: 'home', label: 'Home' },
  { key: 'plans', href: '#/plans', icon: 'workspace_premium', label: 'Bansify Plus' },
  { key: 'account', href: '#/account', icon: 'subscriptions', label: 'Subscriptions' },
  { key: 'benefits', href: '#/benefits', icon: 'verified', label: 'Unlocked benefits' },
  { key: 'billing', href: '#/billing', icon: 'receipt_long', label: 'Billing & invoices' },
  { key: 'settings', href: '#/settings', icon: 'settings', label: 'Settings' },
];

export function AppShell({
  activeNav,
  header,
  session,
  hasPlus,
  hasVerifiedBadge,
  widgetReady,
  drawerOpen,
  onOpenMenu,
  onToggleDrawer,
  onCloseDrawer,
  onToggleSearch,
  onToggleSettings,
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
    let el = host.querySelector('bansify-account-menu') as (HTMLElement & {
      setEntitlements?: (ent: { hasPlus: boolean; hasVerifiedBadge: boolean }) => void;
    }) | null;
    if (!el) {
      el = document.createElement('bansify-account-menu');
      el.setAttribute('size', '40');
      el.setAttribute('auto-sso', '');
      el.setAttribute('hide-trigger-ring', '');
      host.appendChild(el);
    }
    if (session.authenticated && typeof el.setEntitlements === 'function') {
      el.setEntitlements({ hasPlus, hasVerifiedBadge });
    }
  }, [widgetReady, session.authenticated, hasPlus, hasVerifiedBadge]);

  const user = session.user;
  const fullName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || user.username || 'Bansify Account'
    : 'Bansify Account';
  const emailText = user ? (user.email || user.username || 'Signed in') : 'Sign in to manage plans';
  const initial = (fullName || emailText || 'B').trim().slice(0, 1).toUpperCase() || 'B';
  const rawAvatar = user ? (user.avatar_url || user.avatar || user.picture || '') : '';
  const avatarUrl = typeof rawAvatar === 'string' && /^https:\/\//i.test(rawAvatar) ? rawAvatar : '';
  const hideFallbackAvatar = widgetReady;
  const showPlusRing = hasPlus || hasVerifiedBadge;
  const showWidgetRing = session.authenticated && showPlusRing;

  const avatarContent = avatarUrl ? (
    <img src={avatarUrl} alt={fullName} referrerPolicy="no-referrer" />
  ) : (
    initial
  );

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
                <span
                  className={`profile-avatar-wrap ${showPlusRing ? 'has-plus-ring' : ''}`}
                  id="drawer-avatar-wrap"
                >
                  <span
                    className={`profile-avatar-ring ${showPlusRing ? 'plus-ring' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="profile-avatar-circle" id="drawer-avatar" aria-hidden="true">
                    {avatarContent}
                  </span>
                </span>
                <span className="profile-meta">
                  <span className="profile-name-row">
                    <span className="profile-name" id="drawer-name">{fullName}</span>
                    {hasVerifiedBadge && (
                      <span
                        className="material-symbols-outlined verified-tick verified-tick-sm"
                        title="Verified Bansify account"
                        aria-label="Verified"
                      >
                        verified
                      </span>
                    )}
                  </span>
                  <span className="profile-email" id="drawer-email">{emailText}</span>
                </span>
              </a>
            </div>
          </div>
        </aside>

        <div className="workspace">
          <header className="topbar">
            <div className="topbar-inner">
              <div className="topbar-left">
                <button
                  type="button"
                  className="seal seal-blue seal-sm menu-trigger"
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
                <span className="topbar-desktop-context" aria-hidden="true">{header.title}</span>
              </div>
              <div className="topbar-right">
                <div className="topbar-actions-group" role="group" aria-label="Quick actions">
                  <button
                    type="button"
                    className={`topbar-group-btn ${activeNav === 'search' ? 'is-active' : ''}`}
                    id="topbar-search"
                    aria-label={activeNav === 'search' ? 'Close search' : 'Search Bansify Pay'}
                    aria-pressed={activeNav === 'search'}
                    title={activeNav === 'search' ? 'Close search (Ctrl+K)' : 'Search (Ctrl+K)'}
                    onClick={onToggleSearch}
                  >
                    <span className="material-symbols-outlined">search</span>
                  </button>
                  <button
                    type="button"
                    className={`topbar-group-btn ${activeNav === 'settings' ? 'is-active' : ''}`}
                    id="topbar-settings"
                    aria-label={activeNav === 'settings' ? 'Close settings' : 'Settings'}
                    aria-pressed={activeNav === 'settings'}
                    title={activeNav === 'settings' ? 'Close settings' : 'Settings'}
                    onClick={onToggleSettings}
                  >
                    <span className="material-symbols-outlined">settings</span>
                  </button>
                </div>
                {!hideFallbackAvatar && (
                  <a
                    className={`profile-avatar-wrap topbar-avatar-link ${showPlusRing ? 'has-plus-ring' : ''}`}
                    id="account-fallback"
                    href="#/account"
                    aria-label="Your account"
                  >
                    <span
                      className={`profile-avatar-ring ${showPlusRing ? 'plus-ring' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="profile-avatar-circle" aria-hidden="true">
                      {avatarContent}
                    </span>
                  </a>
                )}
                <div
                  className={`widget-avatar-host ${showWidgetRing ? 'has-plus-ring' : ''}`}
                  style={{ display: widgetReady ? 'inline-flex' : 'none' }}
                >
                  {showWidgetRing && <span className="plus-ring" aria-hidden="true" />}
                  <div ref={widgetHostRef} className="widget-avatar-inner" />
                </div>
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

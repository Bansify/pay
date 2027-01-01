import { type CSSProperties, useEffect, useState } from 'react';
import type { BansifySession, PaymentItem, SubscriptionItem } from '../types';
import { api, describeEntitlement, money, when } from '../lib/format';
import { SignInPanel, StatePanel } from '../components/StatePanel';

export function AccountView({
  session,
  hasPlus = false,
  hasVerifiedBadge = false,
  freeOffer = false,
}: {
  session: BansifySession;
  hasPlus?: boolean;
  hasVerifiedBadge?: boolean;
  freeOffer?: boolean;
}) {
  const [status, setStatus] = useState<'loading' | 'auth' | 'error' | 'ready'>('loading');
  const [subs, setSubs] = useState<SubscriptionItem[]>([]);
  const [entitlements, setEntitlements] = useState<Array<[string, unknown]>>([]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    Promise.all([
      api<{ subscriptions?: SubscriptionItem[] }>('/api/v1/me/subscriptions'),
      api<{ entitlements?: Record<string, unknown> }>('/api/v1/me/entitlements'),
    ]).then(([s, e]) => {
      if (cancelled) return;
      if (s.status === 401 || e.status === 401) {
        setStatus('auth');
        return;
      }
      if (!s.ok || !e.ok) {
        setStatus('error');
        return;
      }
      setSubs(s.body.subscriptions || []);
      setEntitlements(Object.entries(e.body.entitlements || {}));
      setStatus('ready');
    });
    return () => {
      cancelled = true;
    };
  }, [session.authenticated]);

  if (status === 'loading') return <div className="notice">Loading your subscriptions…</div>;
  if (status === 'auth') {
    return (
      <SignInPanel contextText="Sign in with your Bansify account to view your active Bansify Plus membership and expiry date." />
    );
  }
  if (status === 'error') return <div className="notice error">Could not load your account. Please try again.</div>;

  const user = session.user;
  const displayName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || user.username || 'Bansify Account'
    : 'Bansify Account';
  const email = user ? (user.email || user.username || '') : '';
  const initial = (displayName || email || 'B').trim().slice(0, 1).toUpperCase() || 'B';
  const rawAvatar = user ? (user.avatar_url || user.avatar || user.picture || '') : '';
  const avatarUrl = typeof rawAvatar === 'string' && /^https:\/\//i.test(rawAvatar) ? rawAvatar : '';
  const showPlusRing = hasPlus || hasVerifiedBadge;

  return (
    <>
      {user && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div className="list-row" style={{ padding: '4px 0', border: 0 }}>
            <div className="list-row-left" style={{ gap: 14 }}>
              <span
                className={`profile-avatar-wrap ${showPlusRing ? 'has-plus-ring' : ''}`}
                style={{ width: 52, height: 52, '--ring-gap-bg': 'var(--bansify-surface-container)' } as CSSProperties}
              >
                <span
                  className={`profile-avatar-ring ${showPlusRing ? 'plus-ring' : ''}`}
                  aria-hidden="true"
                />
                <span className="profile-avatar-circle" style={{ width: 42, height: 42, fontSize: 16 }} aria-hidden="true">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={displayName} referrerPolicy="no-referrer" />
                  ) : (
                    initial
                  )}
                </span>
              </span>
              <div>
                <div className="profile-name-row">
                  <span className="list-row-title" style={{ fontSize: 16, fontWeight: 700 }}>{displayName}</span>
                  {hasVerifiedBadge && (
                    <span
                      className="material-symbols-outlined verified-tick"
                      title="Verified Bansify account"
                      aria-label="Verified"
                    >
                      verified
                    </span>
                  )}
                </div>
                <div className="list-row-meta">
                  {email}{showPlusRing ? ' · Bansify Plus' : ''}
                </div>
              </div>
            </div>
            {showPlusRing && <span className="status-text ok">Plus</span>}
          </div>
        </div>
      )}
      <div className="section-bar">
        <div>
          <h2>Your membership</h2>
          <p className="muted">Unified Bansify Plus status linked to your account.</p>
        </div>
        <a className="tonal-btn" href="#/plans">View durations</a>
      </div>

      {subs.length ? (
        <div className="panel">
          {subs.map(s => (
            <div className="list-row" key={s.id}>
              <div className="list-row-left">
                <span className="seal seal-purple seal-sm" aria-hidden="true">
                  <span className="material-symbols-outlined">workspace_premium</span>
                </span>
                <div>
                  <div className="list-row-title">{s.productName || s.productId}</div>
                  <div className="list-row-meta">
                    {s.currentPeriodEnd ? `Access until ${when(s.currentPeriodEnd)}` : 'No expiry date'}
                  </div>
                </div>
              </div>
              <span className={`status-text ${s.status === 'active' ? 'ok' : ''}`}>{s.status}</span>
            </div>
          ))}
        </div>
      ) : (
        <StatePanel
          icon="subscriptions"
          tone="purple"
          title="No active membership yet"
          description={
            freeOffer
              ? 'Bansify Plus is FREE for everyone right now. Activate instantly to unlock Verified badge, +100 GB Drive storage and Plus across all apps.'
              : 'Join Bansify Plus starting at ₹29/month to unlock Verified badge, +100 GB Drive storage and Plus across all apps.'
          }
          action={<a className="primary-btn" href="#/plans">{freeOffer ? 'Claim Free · ₹0' : 'View Bansify Plus'}</a>}
        />
      )}

      <div className="section-bar">
        <div>
          <h2>Unlocked benefits</h2>
          <p className="muted">Active entitlements synced across your Bansify apps.</p>
        </div>
      </div>
      <div className="panel">
        {entitlements.length ? (
          entitlements.map(([k, v]) => {
            const info = describeEntitlement(k, v);
            return (
              <div className="list-row" key={k}>
                <div className="list-row-left">
                  <span className={`seal seal-${info.tone} seal-sm`} aria-hidden="true">
                    <span className="material-symbols-outlined">{info.icon}</span>
                  </span>
                  <div>
                    <div className="list-row-title">{info.title}</div>
                    <div className="list-row-meta">
                      {info.app} · <code>{k}</code>
                    </div>
                  </div>
                </div>
                <span className="status-text ok tabular">{info.displayValue}</span>
              </div>
            );
          })
        ) : (
          <p className="muted">No benefits unlocked yet.</p>
        )}
      </div>
    </>
  );
}

export function BenefitsView({ session }: { session: BansifySession }) {
  const [status, setStatus] = useState<'loading' | 'auth' | 'error' | 'ready'>('loading');
  const [entitlements, setEntitlements] = useState<Array<[string, unknown]>>([]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    api<{ entitlements?: Record<string, unknown> }>('/api/v1/me/entitlements').then(res => {
      if (cancelled) return;
      if (res.status === 401) {
        setStatus('auth');
        return;
      }
      if (!res.ok) {
        setStatus('error');
        return;
      }
      setEntitlements(Object.entries(res.body.entitlements || {}));
      setStatus('ready');
    });
    return () => {
      cancelled = true;
    };
  }, [session.authenticated]);

  if (status === 'loading') return <div className="notice">Loading your benefits…</div>;
  if (status === 'auth') {
    return (
      <SignInPanel contextText="Sign in with your Bansify account to inspect entitlements synced across Drive and Accounts." />
    );
  }
  if (status === 'error') {
    return <div className="notice error">Could not load your unlocked benefits. Please try again.</div>;
  }

  if (!entitlements.length) {
    return (
      <StatePanel
        icon="verified"
        tone="mint"
        title="No benefits unlocked yet"
        description="Activate Bansify Plus to unlock Verified badge in Accounts, +100 GB in Drive and Plus perks across all apps."
        action={<a className="primary-btn" href="#/plans">View Bansify Plus</a>}
      />
    );
  }

  return (
    <div className="panel">
      {entitlements.map(([k, v]) => {
        const info = describeEntitlement(k, v);
        return (
          <div className="list-row" key={k}>
            <div className="list-row-left">
              <span className={`seal seal-${info.tone} seal-sm`} aria-hidden="true">
                <span className="material-symbols-outlined">{info.icon}</span>
              </span>
              <div>
                <div className="list-row-title">{info.title}</div>
                <div className="list-row-meta">
                  {info.app} · <code>{k}</code>
                </div>
              </div>
            </div>
            <span className="status-text ok tabular">{info.displayValue}</span>
          </div>
        );
      })}
    </div>
  );
}

export function BillingView({ session, freeOffer = false }: { session: BansifySession; freeOffer?: boolean }) {
  const [status, setStatus] = useState<'loading' | 'auth' | 'ready'>('loading');
  const [payments, setPayments] = useState<PaymentItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    api<{ payments?: PaymentItem[] }>('/api/v1/me/payments').then(res => {
      if (cancelled) return;
      if (res.status === 401) {
        setStatus('auth');
        return;
      }
      setPayments(res.ok ? (res.body.payments || []) : []);
      setStatus('ready');
    });
    return () => {
      cancelled = true;
    };
  }, [session.authenticated]);

  return (
    <>
      <section className="featured-card">
        <div className="featured-body">
          <div className="featured-top">
            <span className={`seal ${freeOffer ? 'seal-mint' : 'seal-cyan'} seal-sm`} aria-hidden="true">
              <span className="material-symbols-outlined">{freeOffer ? 'auto_awesome' : 'credit_card'}</span>
            </span>
            <h2>{freeOffer ? 'Free launch offer active' : 'Saved payment methods'}</h2>
          </div>
          <p>
            {freeOffer
              ? 'Payments are not live yet, so Bansify Plus is completely FREE right now (₹0). No card, UPI or test payment is collected. Paid billing via Razorpay will return later.'
              : 'UPI, cards and netbanking are handled securely by Razorpay at checkout. No card details are stored on Bansify servers.'}
          </p>
        </div>
        <a className="tonal-btn" href="#/plans">Bansify Plus</a>
      </section>

      <div className="section-bar">
        <div>
          <h2>Billing history</h2>
          <p className="muted">Recent captured payments for your account.</p>
        </div>
      </div>

      {status === 'loading' && (
        <div className="panel">
          <p className="muted">Loading payments…</p>
        </div>
      )}

      {status === 'auth' && (
        <SignInPanel contextText="Sign in with your Bansify account to view captured payments and receipts." />
      )}

      {status === 'ready' && (
        <div className="panel">
          {payments.length ? (
            payments.map(p => (
              <div className="list-row" key={p.id}>
                <div className="list-row-left">
                  <span className="seal seal-blue seal-sm" aria-hidden="true">
                    <span className="material-symbols-outlined">receipt_long</span>
                  </span>
                  <div>
                    <div className="list-row-title tabular">{money(p.amountPaise)}</div>
                    <div className="list-row-meta">
                      {when(p.createdAt)} · <code>{p.providerPaymentId || p.id}</code>
                    </div>
                  </div>
                </div>
                <span className={`status-text ${p.status === 'captured' ? 'ok' : ''}`}>{p.status}</span>
              </div>
            ))
          ) : (
            <div className="panel">
              <p className="muted">
                No captured payments yet. Payments are captured by Razorpay and appear here
                within a minute of a successful charge; if checkout is not live on this
                deployment, nothing will appear until it is.
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

import { useEffect, useState } from 'react';
import type { CheckoutApiResponse, SubscriptionItem } from '../types';
import {
  api,
  describeEntitlement,
  durationShort,
  durationTitle,
  loadRazorpay,
  money,
  signinUrl,
  when,
} from '../lib/format';
import { SignInPanel } from '../components/StatePanel';

type CheckoutPhase =
  | { kind: 'starting' }
  | { kind: 'verifying' }
  | { kind: 'auth' }
  | { kind: 'error'; message: string }
  | { kind: 'pending_confirm'; paymentId: string }
  | { kind: 'dismissed'; priceId: string }
  | { kind: 'failed'; reason: string };

export function CheckoutView({
  priceId,
  onNavigate,
}: {
  priceId: string;
  onNavigate: (hash: string) => void;
}) {
  const [phase, setPhase] = useState<CheckoutPhase>({ kind: 'starting' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setPhase({ kind: 'starting' });

    async function run() {
      const result = await api<CheckoutApiResponse>('/api/v1/checkout', {
        method: 'POST',
        body: JSON.stringify({ priceId }),
      });
      if (cancelled) return;

      if (result.status === 401) {
        setPhase({ kind: 'auth' });
        return;
      }

      if (!result.ok) {
        const code = result.body?.error || '';
        const message =
          code === 'plan_not_in_free_offer'
            ? 'The 12-month plan is not part of the free offer yet. Please pick 1 or 3 months.'
            : code === 'provider_not_configured' || code === 'provider_disabled' || code === 'provider_unavailable'
              ? 'Payments are not switched on yet. No money was taken.'
              : 'Checkout is not available right now. No payment was taken.';
        setPhase({ kind: 'error', message });
        return;
      }

      if (result.body.provider === 'free' && result.body.ok) {
        const orderId = result.body.order?.id || '';
        const q = new URLSearchParams({ free: '1' });
        if (orderId) q.set('order', orderId);
        if (result.body.alreadyActive) q.set('already', '1');
        onNavigate(`#/paid?${q.toString()}`);
        return;
      }

      if (result.body.provider === 'razorpay' && result.body.checkout && result.body.order) {
        const checkout = result.body.checkout;
        const orderId = result.body.order.id;
        try {
          await loadRazorpay();
          if (cancelled || !window.Razorpay) return;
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
            handler: async (response: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              if (cancelled) return;
              setPhase({ kind: 'verifying' });
              const verified = await api('/api/v1/payments/verify', {
                method: 'POST',
                body: JSON.stringify({
                  orderId,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                }),
              });
              if (cancelled) return;
              if (verified.ok) {
                onNavigate(`#/paid?order=${encodeURIComponent(orderId)}`);
              } else {
                setPhase({ kind: 'pending_confirm', paymentId: response.razorpay_payment_id });
              }
            },
            modal: {
              ondismiss: () => {
                if (!cancelled) setPhase({ kind: 'dismissed', priceId });
              },
            },
          });
          rzp.on('payment.failed', response => {
            if (!cancelled) {
              setPhase({
                kind: 'failed',
                reason: response?.error?.description || 'The payment could not be completed.',
              });
            }
          });
          rzp.open();
        } catch (error) {
          if (!cancelled) {
            setPhase({
              kind: 'error',
              message: error instanceof Error ? error.message : 'Checkout could not start.',
            });
          }
        }
        return;
      }

      if (result.body.checkoutUrl) {
        location.href = result.body.checkoutUrl;
        return;
      }

      setPhase({ kind: 'error', message: 'Checkout is not available right now. No payment was taken.' });
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [priceId, attempt, onNavigate]);

  const backLink = (
    <a className="back-link" href="#/">
      <span className="material-symbols-outlined">arrow_back</span> Back to Home
    </a>
  );

  if (phase.kind === 'starting') return <div className="notice">Activating your Bansify Plus…</div>;
  if (phase.kind === 'verifying') return <div className="notice">Verifying your payment…</div>;
  if (phase.kind === 'auth') {
    return (
      <>
        {backLink}
        <SignInPanel contextText="Sign in with your Bansify account to activate Bansify Plus." />
      </>
    );
  }
  if (phase.kind === 'error') {
    return (
      <>
        {backLink}
        <div className="notice error">{phase.message}</div>
      </>
    );
  }
  if (phase.kind === 'pending_confirm') {
    return (
      <>
        {backLink}
        <div className="panel">
          <div className="notice error">
            Your payment reached Razorpay but is still being confirmed. It will activate automatically in a minute.
          </div>
          <p className="muted" style={{ marginTop: 12 }}>
            Reference: <code>{phase.paymentId}</code>
          </p>
          <div className="panel-actions">
            <a className="primary-btn" href="#/account">Check my account</a>
          </div>
        </div>
      </>
    );
  }
  if (phase.kind === 'dismissed') {
    return (
      <>
        {backLink}
        <div className="panel">
          <h3>Checkout closed</h3>
          <p className="muted">No money was taken. You can retry checkout whenever you are ready.</p>
          <div className="panel-actions">
            <button type="button" className="primary-btn" onClick={() => setAttempt(a => a + 1)}>
              Try again
            </button>
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      {backLink}
      <div className="panel">
        <div className="notice error">{phase.reason}</div>
        <p className="muted" style={{ marginTop: 12 }}>
          No money was taken. You can try again with another payment method.
        </p>
      </div>
    </>
  );
}

export function PayTestView({ params }: { params: URLSearchParams }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<'idle' | 'ok' | 'error'>('idle');

  const id = params.get('order') || '';
  const amount = Number(params.get('amount') || 0);
  const name = params.get('name') || 'Bansify Plus';
  const intervalType = params.get('interval') || 'month';
  const intervalCount = Number(params.get('intervalCount') || 1);

  async function completeMockPay() {
    setBusy(true);
    const r = await api('/api/v1/mock/pay', {
      method: 'POST',
      body: JSON.stringify({ orderId: id }),
    });
    if (r.status === 401) {
      location.href = signinUrl();
      return;
    }
    setResult(r.ok ? 'ok' : 'error');
    setBusy(false);
  }

  return (
    <>
      <a className="back-link" href="#/">
        <span className="material-symbols-outlined">arrow_back</span> Back to Home
      </a>
      <div className="stack">
        <div className="notice">Test mode: no money moves and no card details are collected.</div>
        <div className="panel">
          <p className="muted">Order summary</p>
          <h2 style={{ marginTop: 4 }}>
            {name} · {durationTitle(intervalType, intervalCount)}
          </h2>
          <p className="muted"><code>{id || 'Unknown order'}</code></p>
          <div className="summary-row" style={{ marginTop: 12 }}>
            <span>Total</span>
            <strong className="tabular">
              {money(amount)}
              {durationShort(intervalType, intervalCount)}
            </strong>
          </div>
          <div className="panel-actions">
            <button type="button" className="primary-btn" disabled={busy} onClick={completeMockPay}>
              {busy ? 'Processing…' : 'Complete test payment'}
            </button>
          </div>
        </div>
        {result === 'ok' && (
          <div className="notice">
            Payment simulated successfully.{' '}
            <a href="#/account" style={{ color: 'var(--bansify-primary)', fontWeight: 600 }}>
              View your account →
            </a>
          </div>
        )}
        {result === 'error' && (
          <div className="notice error">Could not complete test payment. Please try again.</div>
        )}
      </div>
    </>
  );
}

export function PaidReturnView({
  orderId,
  isFree = false,
  alreadyActive = false,
  onActivated,
}: {
  orderId: string;
  isFree?: boolean;
  alreadyActive?: boolean;
  onActivated: () => void;
}) {
  const [phase, setPhase] = useState<'polling' | 'active' | 'delayed'>('polling');
  const [activeSub, setActiveSub] = useState<SubscriptionItem | null>(null);
  const [entitlements, setEntitlements] = useState<Array<[string, unknown]>>([]);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      for (let attempt = 0; attempt < 5; attempt++) {
        const [subs, ent] = await Promise.all([
          api<{ subscriptions?: SubscriptionItem[] }>('/api/v1/me/subscriptions'),
          api<{ entitlements?: Record<string, unknown> }>('/api/v1/me/entitlements'),
        ]);
        if (cancelled) return;
        const active = (subs.body?.subscriptions || []).find(
          s => s.status === 'active' && (!s.currentPeriodEnd || s.currentPeriodEnd > Date.now())
        );
        if (subs.ok && active) {
          setActiveSub(active);
          setEntitlements(Object.entries(ent.body?.entitlements || {}));
          setPhase('active');
          onActivated();
          return;
        }
        await new Promise(resolve => window.setTimeout(resolve, 1500));
        if (cancelled) return;
      }
      setPhase('delayed');
    }

    poll();
    return () => {
      cancelled = true;
    };
  }, [orderId, onActivated]);

  if (phase === 'polling') {
    return (
      <div className="panel">
        <h3>Activating your membership…</h3>
        <p className="muted">This usually takes a few seconds.</p>
        {orderId && (
          <p className="muted" style={{ marginTop: 8 }}>
            Reference: <code>{orderId}</code>
          </p>
        )}
      </div>
    );
  }

  if (phase === 'active' && activeSub) {
    return (
      <div className="panel">
        <h3>
          {activeSub.productName || 'Bansify Plus'} is active
          {isFree ? ' (Free launch offer)' : ''}
        </h3>
        <p className="muted">
          {alreadyActive
            ? 'Your Bansify Plus membership was already active - no duplicate order was created.'
            : isFree
              ? 'Activated at ₹0 during our free launch offer - no card or UPI was charged.'
              : activeSub.currentPeriodEnd
                ? `Access until ${when(activeSub.currentPeriodEnd)}`
                : 'Your plan is active.'}
          {!alreadyActive && isFree && activeSub.currentPeriodEnd
            ? ` Access until ${when(activeSub.currentPeriodEnd)}.`
            : ''}
        </p>
        {entitlements.length > 0 && (
          <div style={{ marginTop: 14 }}>
            {entitlements.map(([k, v]) => {
              const info = describeEntitlement(k, v);
              return (
                <div className="summary-row" key={k}>
                  <span>
                    {info.title} · <span className="muted">{info.app}</span>
                  </span>
                  <strong className="tabular">{info.displayValue}</strong>
                </div>
              );
            })}
          </div>
        )}
        <div className="panel-actions">
          <a className="primary-btn" href="#/account">View your account</a>
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      <h3>Still activating</h3>
      <p className="muted">
        Razorpay confirmed your payment. Your plan will appear here automatically - no need to pay again.
      </p>
      <div className="panel-actions">
        <a className="primary-btn" href="#/account">Check my account</a>
      </div>
    </div>
  );
}

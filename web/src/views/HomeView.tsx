import { useEffect, useState } from 'react';
import type { BansifySession, ProductItem, ProductsApiResponse, SubscriptionItem } from '../types';
import { api, getSortedPlusPrices, monthsOf, when } from '../lib/format';
import { PlanPicker } from '../components/PlanPicker';
import { LiveProfilePreview } from '../components/LiveProfilePreview';
import {
  CompareTableSection,
  HowItWorksSection,
  QuickAccessSection,
  WhereItWorksSection,
} from '../components/PlusOverviewSections';

interface HomeViewProps {
  mode: 'home' | 'plans';
  session: BansifySession;
  onNavigate: (hash: string) => void;
  onFreeOfferDetected?: (freeOffer: boolean) => void;
}

export function HomeView({ mode, session, onNavigate, onFreeOfferDetected }: HomeViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [plusProduct, setPlusProduct] = useState<ProductItem | null>(null);
  const [freeOffer, setFreeOffer] = useState(false);
  const [freeOfferMaxMonths, setFreeOfferMaxMonths] = useState(3);
  const [selectedPriceId, setSelectedPriceId] = useState<string | null>(null);
  const [activeSubs, setActiveSubs] = useState<SubscriptionItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    Promise.all([
      api<ProductsApiResponse>('/api/v1/products'),
      api<{ subscriptions?: SubscriptionItem[] }>('/api/v1/me/subscriptions'),
    ]).then(([catalog, sub]) => {
      if (cancelled) return;
      if (!catalog.ok) {
        setError('Plans are temporarily unavailable. Please try again later.');
        setLoading(false);
        return;
      }
      const list = catalog.body.products || [];
      const isFree = Boolean(catalog.body.freeOffer);
      const maxFreeMonths = Number(catalog.body.freeOfferMaxMonths || 3);
      setFreeOffer(isFree);
      setFreeOfferMaxMonths(maxFreeMonths);
      onFreeOfferDetected?.(isFree);
      const plus = list.find(p => p.code === 'bansify_plus') || list[0] || null;
      setPlusProduct(plus);
      const sorted = getSortedPlusPrices(plus);
      const eligible = isFree
        ? sorted.filter(p => {
            const m = monthsOf(p.interval, p.intervalCount);
            return m > 0 && m <= maxFreeMonths;
          })
        : sorted;
      const defaultPrice = (eligible[eligible.length - 1] || sorted[0])?.id || null;
      setSelectedPriceId(prev =>
        prev && eligible.some(p => p.id === prev) ? prev : defaultPrice
      );

      const now = Date.now();
      const active = (sub.body?.subscriptions || []).filter(
        s => s.status === 'active' && (!s.currentPeriodEnd || s.currentPeriodEnd > now)
      );
      setActiveSubs(active);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [session.authenticated, onFreeOfferDetected]);

  if (loading) {
    return <div className="notice">Loading Bansify Plus…</div>;
  }

  if (error) {
    return <div className="notice error">{error}</div>;
  }

  const active = activeSubs[0] || null;
  const activeProductCodes = new Set(activeSubs.map(s => s.productCode).filter(Boolean) as string[]);

  return (
    <>
      {freeOffer && (
        <section className="offer-banner" aria-label="Free launch offer">
          <div className="featured-body">
            <div className="featured-top">
              <span className="seal seal-mint seal-sm" aria-hidden="true">
                <span className="material-symbols-outlined">auto_awesome</span>
              </span>
              <h2>Free for everyone right now</h2>
              <span className="offer-badge">₹0 Launch Offer</span>
            </div>
            <p>
              Paid checkout is not live yet, so <strong>1-month and 3-month</strong> Bansify Plus plans are completely <strong>FREE</strong> right now - no card, no UPI, and no test payment needed. Pick a plan below and activate instantly.
            </p>
          </div>
          <a
            className="primary-btn"
            href={active ? '#/account' : '#plan-picker'}
            onClick={e => {
              if (!active) {
                e.preventDefault();
                document.getElementById('plan-picker')?.scrollIntoView({ behavior: 'smooth' });
              }
            }}
          >
            {active ? 'View account' : 'Claim free'}
          </a>
        </section>
      )}

      {active && (
        <section className="featured-card">
          <div className="featured-body">
            <div className="featured-top">
              <span className="seal seal-mint seal-sm" aria-hidden="true">
                <span className="material-symbols-outlined">verified_user</span>
              </span>
              <h2>{active.productName || 'Bansify Plus'} is active</h2>
            </div>
            <p>
              {active.currentPeriodEnd
                ? `Active until ${when(active.currentPeriodEnd)} · Verified badge, +100 GB Drive storage and Plus perks are live on your account.`
                : 'Your unified Bansify Plus membership is active across all Bansify services.'}
            </p>
          </div>
          <a className="tonal-btn" href="#/account">Manage</a>
        </section>
      )}

      <div className="section-bar">
        <div>
          <h2>{freeOffer ? 'Claim your free Bansify Plus duration' : 'Choose your Bansify Plus duration'}</h2>
          <p className="muted">
            {freeOffer
              ? 'Try 1 month or 3 months free during early launch - the 12-month plan will open with paid checkout.'
              : 'Tap any option below - all durations include the full ecosystem bundle.'}
          </p>
        </div>
      </div>

      <PlanPicker
        plusProduct={plusProduct}
        selectedPriceId={selectedPriceId}
        activeProductCodes={activeProductCodes}
        freeOffer={freeOffer}
        freeOfferMaxMonths={freeOfferMaxMonths}
        onSelectPrice={setSelectedPriceId}
        onStartCheckout={priceId => onNavigate(`#/checkout?price=${encodeURIComponent(priceId)}`)}
        onManageAccount={() => onNavigate('#/account')}
      />

      <LiveProfilePreview session={session} />
      <WhereItWorksSection />
      <CompareTableSection freeOffer={freeOffer} />
      <HowItWorksSection freeOffer={freeOffer} />
      {mode === 'home' && <QuickAccessSection />}
    </>
  );
}

import type { ProductItem } from '../types';
import {
  billingNote,
  durationShort,
  durationTitle,
  getSortedPlusPrices,
  money,
  monthsOf,
} from '../lib/format';

interface PlanPickerProps {
  plusProduct: ProductItem | null;
  selectedPriceId: string | null;
  activeProductCodes: Set<string>;
  freeOffer?: boolean;
  onSelectPrice: (priceId: string) => void;
  onStartCheckout: (priceId: string) => void;
  onManageAccount?: () => void;
}

export function PlanPicker({
  plusProduct,
  selectedPriceId,
  activeProductCodes,
  freeOffer = false,
  onSelectPrice,
  onStartCheckout,
  onManageAccount,
}: PlanPickerProps) {
  const prices = getSortedPlusPrices(plusProduct);
  if (!plusProduct || !prices.length) {
    return <div className="notice">Plans are temporarily unavailable.</div>;
  }

  const chosen =
    (selectedPriceId && prices.find(p => p.id === selectedPriceId)) ||
    prices[prices.length - 1];

  const baseMonthly =
    prices.find(p => monthsOf(p.interval, p.intervalCount) === 1)?.amountPaise || 0;
  const maxMonths = Math.max(...prices.map(p => monthsOf(p.interval, p.intervalCount)));
  const isOwned = activeProductCodes.has(plusProduct.code);

  const chosenMonths = monthsOf(chosen.interval, chosen.intervalCount);
  const chosenPerMo = chosenMonths > 0 ? Math.round(chosen.amountPaise / chosenMonths) : chosen.amountPaise;
  const chosenSave =
    baseMonthly > 0 && chosenMonths > 1
      ? Math.max(0, baseMonthly * chosenMonths - chosen.amountPaise)
      : 0;
  const ctaLabel = freeOffer
    ? (isOwned ? 'Already active · Manage' : 'Activate Free · ₹0')
    : isOwned
      ? `Extend ${durationTitle(chosen.interval, chosen.intervalCount)} · ${money(chosen.amountPaise)}`
      : `Get Bansify Plus · ${money(chosen.amountPaise)}`;

  const summaryMeta = freeOffer
    ? `${durationTitle(chosen.interval, chosen.intervalCount)} access · Early launch free offer · No card, UPI or test checkout`
    : [
        `${durationTitle(chosen.interval, chosen.intervalCount)} access`,
        chosenMonths > 1 ? `${money(chosenPerMo)}/mo effective` : 'Pay monthly',
        chosenSave > 0 ? `You save ${money(chosenSave)}` : 'UPI, cards & netbanking via Razorpay',
      ].join(' · ');

  return (
    <div id="plan-picker">
      <div className="card-grid plans-grid">
        {prices.map(price => {
          const months = monthsOf(price.interval, price.intervalCount);
          const isBest = months === maxMonths && prices.length > 1;
          const isSelected = chosen.id === price.id;
          const perMonthPaise = months > 0 ? Math.round(price.amountPaise / months) : price.amountPaise;
          const savePaise =
            baseMonthly > 0 && months > 1
              ? Math.max(0, baseMonthly * months - price.amountPaise)
              : 0;
          const savePct =
            baseMonthly > 0 && months > 1
              ? Math.max(0, Math.round((savePaise / (baseMonthly * months)) * 100))
              : 0;

          const sealTone = isBest ? 'peach' : months >= 3 ? 'mint' : 'blue';
          const sealIcon = isBest ? 'workspace_premium' : months >= 3 ? 'date_range' : 'calendar_today';
          const tagLabel = freeOffer
            ? (isBest ? 'Best value · 100% FREE' : 'Free launch offer')
            : isBest
              ? (savePct ? `Best value · Save ${savePct}%` : 'Best value')
              : savePct
                ? `Save ${savePct}%`
                : 'Monthly';

          return (
            <button
              key={price.id}
              type="button"
              className={`tile-card tier-card ${isSelected ? 'is-selected' : ''}`}
              aria-pressed={isSelected}
              onClick={() => onSelectPrice(price.id)}
            >
              <div className="tile-top">
                <span className={`seal seal-${sealTone} seal-md`} aria-hidden="true">
                  <span className="material-symbols-outlined">{sealIcon}</span>
                </span>
                <span className="tier-radio" aria-hidden="true">
                  <span className="material-symbols-outlined">check</span>
                </span>
              </div>
              <div>
                <div
                  className={`tile-kind ${freeOffer ? 'tier-free-tag' : (savePct || isBest ? 'tier-savings' : '')}`}
                  style={{ paddingTop: 0, marginBottom: 4 }}
                >
                  {tagLabel}
                </div>
                <h3>{durationTitle(price.interval, price.intervalCount)}</h3>
                <p className="tile-desc">
                  {freeOffer ? 'Full access · Free right now' : billingNote(price.interval, price.intervalCount)}
                </p>
              </div>
              <div className="plan-footer">
                {freeOffer ? (
                  <>
                    <div className="price-row">
                      <del className="price-strike">{money(price.amountPaise)}</del>
                      <span className="price-free">FREE</span>
                      <small>₹0</small>
                    </div>
                    <div className="tier-rate">No payment needed · Instant unlock</div>
                  </>
                ) : (
                  <>
                    <div className="price-row">
                      {money(price.amountPaise)}
                      <small>{durationShort(price.interval, price.intervalCount)}</small>
                    </div>
                    <div className="tier-rate">
                      {months > 1
                        ? `${money(perMonthPaise)}/mo · Save ${money(savePaise)}`
                        : `${money(price.amountPaise)}/mo standard`}
                    </div>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="checkout-bar">
        <div className="checkout-bar-info">
          <div className="checkout-bar-title">
            Bansify Plus · {durationTitle(chosen.interval, chosen.intervalCount)}
            {freeOffer && (
              <span className="checkout-free-inline">
                <del className="price-strike">{money(chosen.amountPaise)}</del> FREE
              </span>
            )}
          </div>
          <div className="checkout-bar-meta">{summaryMeta}</div>
        </div>
        <button
          type="button"
          className="primary-btn"
          onClick={() => (freeOffer && isOwned && onManageAccount ? onManageAccount() : onStartCheckout(chosen.id))}
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}

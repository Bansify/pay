export function WhereItWorksSection() {
  return (
    <>
      <div className="section-bar">
        <div>
          <h2>What you get &amp; where it works</h2>
          <p className="muted">
            Every Bansify Plus benefit unlocks automatically across your Bansify apps - no separate purchases.
          </p>
        </div>
      </div>
      <div className="apps-benefit-grid">
        <article className="app-benefit-card">
          <div className="app-benefit-head">
            <span className="seal seal-blue seal-md" aria-hidden="true">
              <span className="material-symbols-outlined">verified</span>
            </span>
            <div>
              <div className="app-benefit-app">Bansify Accounts</div>
              <h3>Verified blue badge</h3>
            </div>
          </div>
          <p>
            Shows a verified blue tick next to your profile across Bansify Accounts and connected apps so people know it is really you.
          </p>
          <div className="app-benefit-foot">accounts.bansify.com · Synced automatically</div>
        </article>

        <article className="app-benefit-card">
          <div className="app-benefit-head">
            <span className="seal seal-mint seal-md" aria-hidden="true">
              <span className="material-symbols-outlined">cloud</span>
            </span>
            <div>
              <div className="app-benefit-app">Bansify Drive</div>
              <h3>+100 GB extra storage</h3>
            </div>
          </div>
          <p>
            Adds 100 GB of extra cloud storage directly on top of your free quota for documents, photos, videos and backups.
          </p>
          <div className="app-benefit-foot">drive.bansify.com · Instant quota upgrade</div>
        </article>

        <article className="app-benefit-card">
          <div className="app-benefit-head">
            <span className="seal seal-purple seal-md" aria-hidden="true">
              <span className="material-symbols-outlined">mail</span>
            </span>
            <div>
              <div className="app-benefit-app">Bansify Mail &amp; Cloud</div>
              <h3>Shared account storage</h3>
            </div>
          </div>
          <p>
            Your expanded storage pool keeps attachments and messages flowing smoothly without running into tight space limits.
          </p>
          <div className="app-benefit-foot">mail.bansify.com · Uses your Bansify quota</div>
        </article>

        <article className="app-benefit-card">
          <div className="app-benefit-head">
            <span className="seal seal-peach seal-md" aria-hidden="true">
              <span className="material-symbols-outlined">auto_awesome</span>
            </span>
            <div>
              <div className="app-benefit-app">Whole Bansify Ecosystem</div>
              <h3>One pass for all Plus perks</h3>
            </div>
          </div>
          <p>
            One unified Plus status across Mail, Drive, Accounts and upcoming features in AI, Meet, Store and GitPlus.
          </p>
          <div className="app-benefit-foot">All Bansify apps · Single simple renewal</div>
        </article>
      </div>
    </>
  );
}

export function CompareTableSection({ freeOffer = false }: { freeOffer?: boolean }) {
  return (
    <>
      <div className="section-bar">
        <div>
          <h2>Free vs Bansify Plus</h2>
          <p className="muted">See exactly what upgrades when you activate Bansify Plus.</p>
        </div>
      </div>
      <div className="panel compare-panel">
        <div className="compare-row compare-head">
          <span>Benefit</span>
          <span>Free</span>
          <span>Bansify Plus</span>
        </div>
        <div className="compare-row">
          <span className="compare-feature">Profile verification</span>
          <span className="compare-free">Standard</span>
          <span className="compare-plus">
            <span className="material-symbols-outlined" aria-hidden="true">check_circle</span> Verified blue tick
          </span>
        </div>
        <div className="compare-row">
          <span className="compare-feature">Bansify Drive storage</span>
          <span className="compare-free">Base quota</span>
          <span className="compare-plus">
            <span className="material-symbols-outlined" aria-hidden="true">check_circle</span> +100 GB extra
          </span>
        </div>
        <div className="compare-row">
          <span className="compare-feature">Ecosystem Plus tier</span>
          <span className="compare-free">-</span>
          <span className="compare-plus">
            <span className="material-symbols-outlined" aria-hidden="true">check_circle</span> Active across all apps
          </span>
        </div>
        <div className="compare-row">
          <span className="compare-feature">Billing &amp; renewal</span>
          <span className="compare-free">Free forever</span>
          <span className="compare-plus">
            <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>{' '}
            {freeOffer ? (
              <span>
                <del className="price-strike">₹29/mo</del> FREE right now
              </span>
            ) : (
              'From ₹20.75/mo (annual)'
            )}
          </span>
        </div>
      </div>
    </>
  );
}

export function HowItWorksSection({ freeOffer = false }: { freeOffer?: boolean }) {
  return (
    <>
      <div className="section-bar">
        <div>
          <h2>How activation works</h2>
          <p className="muted">Takes less than a minute - nothing to configure manually.</p>
        </div>
      </div>
      <div className="steps-grid">
        <div className="step-card">
          <span className="step-num">01</span>
          <h3>Pick a duration</h3>
          <p>
            {freeOffer
              ? 'Pick 1 month (₹29) or 3 months (₹79) - both are FREE right now. The 12-month plan will launch with paid checkout.'
              : 'Choose 1 month (₹29), 3 months (₹79), or 12 months (₹249). Every option unlocks the full Plus bundle.'}
          </p>
        </div>
        <div className="step-card">
          <span className="step-num">02</span>
          <h3>{freeOffer ? 'Activate in 1 tap' : 'Pay securely'}</h3>
          <p>
            {freeOffer
              ? 'No card, UPI or test checkout required right now. Your membership turns on immediately at ₹0.'
              : 'Complete payment with UPI, cards or netbanking on Razorpay. Bansify never stores your card details.'}
          </p>
        </div>
        <div className="step-card">
          <span className="step-num">03</span>
          <h3>Unlocked everywhere</h3>
          <p>Your blue tick, +100 GB Drive space and Plus status sync automatically to your Bansify account.</p>
        </div>
      </div>
    </>
  );
}

export function QuickAccessSection() {
  return (
    <>
      <div className="section-bar">
        <div>
          <h2>Quick access</h2>
          <p className="muted">Jump straight to your membership status, benefits or receipts.</p>
        </div>
      </div>
      <div className="card-grid shortcuts-grid">
        <a className="tile-card" href="#/account">
          <div className="tile-top">
            <span className="seal seal-purple seal-md" aria-hidden="true">
              <span className="material-symbols-outlined">subscriptions</span>
            </span>
            <span className="tile-arrow material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </div>
          <div>
            <h3>Subscriptions</h3>
            <p className="tile-desc">Active membership status and expiry date</p>
          </div>
        </a>
        <a className="tile-card" href="#/benefits">
          <div className="tile-top">
            <span className="seal seal-mint seal-md" aria-hidden="true">
              <span className="material-symbols-outlined">verified</span>
            </span>
            <span className="tile-arrow material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </div>
          <div>
            <h3>Unlocked benefits</h3>
            <p className="tile-desc">See live perks synced to Drive and Accounts</p>
          </div>
        </a>
        <a className="tile-card" href="#/billing">
          <div className="tile-top">
            <span className="seal seal-cyan seal-md" aria-hidden="true">
              <span className="material-symbols-outlined">receipt_long</span>
            </span>
            <span className="tile-arrow material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </div>
          <div>
            <h3>Billing &amp; invoices</h3>
            <p className="tile-desc">Payment methods and Razorpay receipts</p>
          </div>
        </a>
      </div>
    </>
  );
}

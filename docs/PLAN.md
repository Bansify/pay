# Plan

Each phase is shippable on its own. A phase is done when it is deployed and verified, not when the
code is merged.

## Phase 1 - Foundation (done)

- [x] D1 `payments` with the full billing schema
- [x] Worker `pay` at `pay.bansify.com/api/*`
- [x] Public catalog `GET /api/v1/products`
- [x] Entitlements read: service (`/api/v1/entitlements/:userId`) and user (`/api/v1/me/entitlements`)
- [x] Seed catalog: Bansify Plus, Verified badge, Drive +100 GB
- [x] Static landing page on Pages showing the live catalog
- [x] Login through Bansify Accounts SSO (`pay` trusted as a first-party redirect)

## Phase 2 - Checkout (code done, awaiting keys)

- [x] `POST /api/v1/checkout` - creates an order and returns Razorpay Checkout options
- [x] Test provider (`PROVIDER=mock`): order → settle → subscription → entitlements, no money
- [x] `PAY_INTERNAL_TOKEN` generated and installed on the Worker
- [x] Billing portal view: subscriptions and unlocked entitlements, payment history
- [x] Razorpay order creation (`POST /orders`) with our own amount/currency
- [x] Razorpay Checkout on the pay page (script loaded only when checkout starts)
- [x] Return page `#/paid` - "payment received, activating…" (no entitlement granted here)
- [x] Checkout signature verification + amount/currency read-back before granting
- [ ] Razorpay **test mode** keys wired as Worker secrets
- [ ] Live test payment end to end (test UPI/card), then live keys
- [ ] Invoices list in the portal, cancel flow

Exit criteria: a paid order lands in `payments`, opens a subscription and grants its entitlements.

## Phase 3 - Webhooks and entitlements (code done)

- [x] `POST /api/v1/webhooks/razorpay` with HMAC signature verification
- [x] Idempotent event storage in `webhook_events`; a failed event stays retryable
- [x] `payment.captured` settles exactly once; `payment.failed` marks the order failed
- [x] Grant entitlements from the paid order; renewals extend the same subscription
- [ ] Subscription state machine: `created → active → past_due → halted → cancelled`
- [ ] Revoke entitlements when a subscription lapses
- [ ] Register the webhook URL + secret in the Razorpay dashboard

Exit criteria: a test webhook grants `drive.storage.extra_gb = 100`, a cancellation removes it.

## Phase 4 - Consumers

- [ ] Accounts: blue tick driven by `accounts.verified_badge`
- [ ] Drive: quota = base + `drive.storage.extra_gb`
- [ ] Mail/others: respect `bansify.plus` where it changes limits
- [ ] Cache the entitlement read (60s) in each consumer

Exit criteria: buying the add-on changes what the product actually allows, within a minute.

## Phase 5 - Money operations

- [ ] GST invoices: 18%, place of supply, sequential numbering
- [ ] Refunds (full/partial) with entitlement rollback
- [ ] Dunning: retries, grace period, emails
- [ ] Admin dashboard: subscriptions, payments, manual grants with an audit trail
- [ ] Reconciliation report: provider settlements vs `payments` rows

## Open questions for the owner

1. Are prices tax-inclusive or exclusive? Invoices must state it.
2. Refund window and policy text (legal review).
3. Does Plus include the badge and storage, or are they always separate add-ons?
4. Business entity details for the invoice header (GSTIN, address).
5. Razorpay account: test keys only for now, or live keys with KYC complete?

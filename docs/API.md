# API

Base URL: `https://pay.bansify.com`. All responses are JSON. Money is an integer number of paise.

## `GET /api/health`

Liveness and configuration. No authentication.

```json
{
  "ok": true,
  "service": "bansify-pay",
  "environment": "production",
  "provider": "razorpay",
  "database": { "bound": true, "products": 3 },
  "configured": { "internalToken": true, "authHub": true, "razorpay": true, "webhookSecret": true }
}
```

`provider` is `razorpay`, `mock` (non-production only), or `disabled` when no gateway keys exist.

## `GET /api/v1/products`

Public catalog. Products with their active prices.

```json
{
  "products": [
    {
      "id": "prod_plus",
      "code": "bansify_plus",
      "name": "Bansify Plus",
      "description": "Core subscription tier",
      "kind": "subscription",
      "prices": [
        { "id": "price_plus_m", "currency": "INR", "amountPaise": 9900, "interval": "month" }
      ]
    }
  ]
}
```

`kind` is `subscription` or `addon`. `interval` is `month`, `year` or `once`.

## `GET /api/v1/entitlements/:userId`

Service-to-service. Requires `x-internal-token: <PAY_INTERNAL_TOKEN>` (or the same value as a bearer
token). Returns 403 when the token is missing or wrong.

```json
{
  "userId": "user_123",
  "entitlements": { "drive.storage.extra_gb": 100, "accounts.verified_badge": true }
}
```

Expired rows are omitted, so a consumer never has to check `expires_at` itself.

## `GET /api/v1/me/entitlements`

User-scoped. Authenticates by forwarding the caller's `Authorization` or `Cookie` header to Bansify
Accounts (`AUTH_HUB_URL/api/auth/me`). Returns `401 {"error":"unauthenticated"}` when that fails.

```json
{ "userId": "user_123", "entitlements": { "bansify.plus": true } }
```

## `GET /api/v1/me/subscriptions`

The caller's subscriptions, newest first.

```json
{ "userId": "user_123", "subscriptions": [
  { "id": "sub_abc", "productId": "prod_plus", "productName": "Bansify Plus", "productCode": "bansify_plus",
    "priceId": "price_plus_m", "status": "active", "currentPeriodEnd": 1767225600000, "cancelAtPeriodEnd": false }
] }
```

## `GET /api/v1/me/payments`

The caller's payments, newest first, at most 50.

```json
{ "userId": "user_123", "payments": [
  { "id": "pay_…", "providerPaymentId": "pay_Nx…", "amountPaise": 9900, "currency": "INR",
    "status": "captured", "createdAt": 1767225600000 }
] }
```

## `POST /api/v1/checkout`

Body: `{"priceId": "price_plus_m"}`. Requires a Bansify session and a JSON content type.

With Razorpay configured:

```json
{ "provider": "razorpay",
  "order": { "id": "ord_1f3c…", "amountPaise": 9900, "currency": "INR", "interval": "month",
             "product": { "id": "prod_plus", "name": "Bansify Plus", "code": "bansify_plus" } },
  "checkout": {
    "keyId": "rzp_live_…",
    "razorpayOrderId": "order_Nx…",
    "amountPaise": 9900,
    "currency": "INR",
    "name": "Bansify Plus",
    "description": "Bansify monthly plan",
    "prefill": { "email": "user@example.com", "name": "User" },
    "notes": { "orderId": "ord_1f3c…", "productCode": "bansify_plus" }
  } }
```

The amount and currency always come from our own `prices` row; the browser never sends money values.
`provider` can also be `mock` (non-production, returns `checkoutUrl`) or `disabled`/unavailable, which
returns `503 provider_disabled` / `503 provider_unavailable` and creates no order.

## `POST /api/v1/payments/verify`

Called by the checkout page after Razorpay's handler fires. Requires a Bansify session.

```json
{ "orderId": "ord_1f3c…",
  "razorpay_order_id": "order_Nx…",
  "razorpay_payment_id": "pay_Nx…",
  "razorpay_signature": "9f2c…" }
```

Checks, in order: the order belongs to the caller and is payable; the Razorpay order id matches; the
HMAC-SHA256 signature matches `HMAC(`${order_id}|${payment_id}`, key_secret)`. A valid signature only
proves the pair came from Razorpay, so the payment is then read back from the Razorpay API and its
amount, currency, order and status must match. `authorized` payments are captured first.

```json
{ "ok": true, "orderId": "ord_1f3c…", "paymentId": "pay_Nx…", "alreadyPaid": false,
  "subscriptionId": "sub_1f3c…", "entitlements": { "bansify.plus": true } }
```

If Razorpay has not confirmed capture yet the response is `502 {"error":"capture_failed","pending":true}`
and the webhook finishes the job; no entitlement is granted twice.

## `POST /api/v1/webhooks/razorpay`

Razorpay calls this. No session is used: the body is authenticated with
`x-razorpay-signature`, an HMAC-SHA256 of the raw request body keyed with `RAZORPAY_WEBHOOK_SECRET`.

* `payment.captured` settles the matching order exactly once. The order is located by
  `payment.notes.orderId`, or by `payment.order_id` against `orders.provider_order_id`.
  The payment amount and currency must equal the order's, or nothing is granted.
* `payment.failed` marks a `created` order failed.
* Any other event is recorded in `webhook_events` and acknowledged.

Every delivery is idempotent: `x-razorpay-event-id` (or a body hash) is inserted first, so a replay
returns `{"ok":true,"duplicate":true}` and never settles twice.

## `POST /api/v1/mock/pay`

Test provider in non-production only (`403 mock_disabled` otherwise). Body: `{"orderId": "ord_…"}`.

The order owner may settle it with a session; the service token may settle any order (used by tests).
Repeating the call is safe: an already-paid order returns `{"ok": true, "alreadyPaid": true}`.

```json
{ "ok": true, "orderId": "ord_1f3c…", "paymentId": "mock_1f3c…", "testMode": true,
  "subscriptionId": "sub_1f3c…", "entitlements": { "bansify.plus": true },
  "message": "Test provider: no money moved." }
```

Settling writes atomically in one D1 batch: `orders.status = paid`, a `payments` row, an `active`
subscription, the product's entitlements, and an `audit_log` entry. The order row still being
`created` is the guard, so only one settlement can ever win.

## Planned

| Endpoint | Phase |
| --- | --- |
| `GET /api/v1/me/invoices` | 4 |
| `POST /api/v1/subscriptions/:id/cancel` | 4 |

## Errors

| Status | Body | Meaning |
| --- | --- | --- |
| 400 | `{"error":"bad_request"}` | malformed input or bad signature |
| 401 | `{"error":"unauthenticated"}` | no valid Bansify session |
| 403 | `{"error":"forbidden"}` | wrong or missing service token |
| 404 | `{"error":"not_found"}` | unknown path, price or order |
| 409 | `{"error":"order_mismatch"}` | order/currency/amount/state conflict |
| 415 | `{"error":"json_required"}` | mutation without a JSON content type |
| 503 | `{"error":"provider_disabled"}` | no gateway keys configured yet |
| 502 | `{"error":"provider_unreachable"}` | Razorpay call failed; retry or wait for webhook |

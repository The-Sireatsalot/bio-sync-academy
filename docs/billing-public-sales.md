# Public billing sales

This is a new-sales gate, not an entitlement change. Existing Pro Plus and Max
subscriptions, credit allotments, invoice recovery, and webhooks are unchanged.

## Production configuration (not applied)

Before a separately authorized publish, explicitly set the API server's
production environment variable:

    BILLING_PUBLIC_PAID_TIERS=pro

The unset default is also `pro`, but production should set it explicitly.
Recognized comma-separated tier IDs are `pro`, `pro_plus`, and `max`.
An empty or unrecognized value exposes no paid subscription tiers.
Free and configured credit packs remain available.

Do not change Stripe products, prices, portal configuration, webhook settings,
allotments, or schema for this rollout. No publish is part of this change.

## Verification

- GET `/api/pricing` must return Free and Pro, plus the existing packs.
- Hidden or unknown subscription price IDs must be rejected before checkout.
- With mocked Stripe, subscriptions in active, trialing, past_due, unpaid, or
  incomplete status must block new subscription checkout, even when scheduled
  to cancel. Canceled/ended subscriptions must allow it.
- Stripe lookup failures must create no session. Packs bypass the subscription
  guard and remain purchasable by subscribers.
- The success page retries confirmation at most four times, with a 15-second
  per-request deadline and 1.5 seconds between attempts. Pending/loading states
  must not claim activation, credit delivery, or receipt delivery.
- Simulate pricing failure: show the unavailable message, Retry pricing, and
  Free only; never display guessed paid prices.
- Verify Contact matches the existing footer link.

Use mocked external I/O for billing tests. Do not create live sessions, charges,
cancellations, or credit grants to verify this change.
# Plan Re-Sync Visibility — When Does the User See the New Plan?

## Summary

After an admin calls `POST /api/admin/sync-user-plan`, the correct plan is
visible **on the user's next page load** (next `GET /auth/me` request). The
Admin Users directory and authenticated plan response use the same resolver
contract, so an active mirror row cannot be shown as Free in one surface and
Pro in the other.

The sync endpoint performs a **full repair before changing Clerk metadata**:

1. Retrieves and verifies the live Stripe subscription is active or trialing.
2. Derives the plan from the subscription's price IDs.
3. Repairs the local user customer/subscription pointers.
4. Upserts and re-reads the local `stripe.subscriptions` row via `_raw_data`.
5. Patches Clerk `publicMetadata.plan` only after the local billing state is verified.
6. Reconciles paid invoice credits by invoice ID.

If any required local repair or credit reconciliation fails, the endpoint returns
an error and does not report a successful sync.

---

## Shared Plan Resolution Contract

```
1. `MAX_TIER_EMAILS` is checked first. A matching email is always `Max`.
2. A local subscription pointer must have a mirror row with status `active` or
   `trialing`. That verified mirror metadata determines `Free`, `Pro`,
   `Pro Plus`, or `Max`; unknown metadata on a verified paying subscription
   receives the existing safe `Pro` allowance.
3. If a customer or subscription pointer exists but the subscription is
   missing, inactive, or cannot be read, the result is `Free`.
4. Only an identity with no Stripe customer or subscription pointer may use
   known Clerk metadata as the compatibility fallback for a webhook gap.
5. Otherwise the result is `Free`.

`GET /auth/me`, `getPlanName()`, and `GET /admin/users` all use this contract.
The directory's identity-only fallback is limited to the optional
`stripe.subscriptions` schema being absent; it never turns a required billing
query failure into Free-looking data while claiming the billing state is
known.
```

## The End-to-End Sync Flow

```
Admin calls POST /api/admin/sync-user-plan
  │
  ├─ 1. Looks up user row by email in the database
  ├─ 2. Retrieves the Stripe subscription live (uncached Stripe client)
  ├─ 3. Validates subscription is active or trialing
  ├─ 4. Derives the plan name from the subscription's price IDs
  ├─ 5. storage.upsertSubscription(subscriptionId, stripePayload, planName)
           ├─ Injects planName into stripePayload.metadata
           ├─ Fetches _account_id from stripe.accounts
           └─ INSERT INTO stripe.subscriptions (_raw_data, _account_id) …
              ON CONFLICT ON CONSTRAINT subscriptions_pkey DO UPDATE
              SET _raw_data = EXCLUDED._raw_data
              (generated columns status / customer / metadata derive automatically)
  ├─ 6. Re-reads and validates the local pointers and mirror
  ├─ 7. clerkClient.users.updateUser({ publicMetadata: { plan } })
  └─ 8. Reconciles each paid invoice at its invoice-id boundary
```

The local repair is required. If it fails (for example, the Stripe mirror
schema is absent or `stripe.accounts` is empty), Clerk is not updated and the
endpoint returns an error that is safe to retry.

---

## Why _raw_data, Not Direct Column Writes

The `stripe-replit-sync` package (migrations 0042 + 0048 + 0050) converts all
named columns in `stripe.subscriptions` to **STORED GENERATED** columns derived
from a single `_raw_data jsonb` blob:

```sql
-- Migration 0042 + 0048 (simplified)
ALTER TABLE stripe.subscriptions ADD COLUMN _raw_data jsonb;
ALTER TABLE stripe.subscriptions ADD COLUMN status text
  GENERATED ALWAYS AS ((_raw_data->>'status')::text) STORED;
ALTER TABLE stripe.subscriptions ADD COLUMN customer text
  GENERATED ALWAYS AS ((_raw_data->>'customer')::text) STORED;
ALTER TABLE stripe.subscriptions ADD COLUMN metadata jsonb
  GENERATED ALWAYS AS (_raw_data->'metadata') STORED;
-- Migration 0050
ALTER TABLE stripe.subscriptions ADD COLUMN id text
  GENERATED ALWAYS AS ((_raw_data->>'id')::text) STORED;
ALTER TABLE stripe.subscriptions ADD PRIMARY KEY (id);
```

PostgreSQL rejects direct writes to generated columns. `upsertSubscription`
writes only the two writable columns (`_raw_data`, `_account_id`) and lets the
database derive everything else.

---

## Entitled Subscription Statuses

`getPlanName()`, the sync endpoint, and the directory resolver all recognise
**`"active"` and `"trialing"`** as entitlement-bearing statuses through the
shared plan-resolution module.

Any status outside these two sets (canceled, past_due, incomplete, …) causes
both the sync to reject with 422 and `getPlanName()` to return "Free".

---

## Gap Scenario: Stripe Webhook Missed

| Step | What happened |
|------|---------------|
| User subscribes | Stripe fires `invoice.payment_succeeded` |
| Webhook dropped | `syncClerkPlan` never runs; `stripe.subscriptions` row not created |
| User loads app | `getPlanName()` → no sub row → "Free"; Clerk metadata also "free" → user sees "Free" |
| Admin calls sync | Steps 5–7 repair the local pointers/mirror, then set Clerk `publicMetadata.plan = "Pro"` ✓ |
| User reloads | `getPlanName()` → row present, status "active", planName "Pro" → "pro" ✓ |

Both resolution paths now return the paid plan immediately after the sync.

---

## Important Caveats

### users.stripeSubscriptionId must be set or recoverable

If the users row has no `stripeSubscriptionId` but has a customer ID, the
endpoint searches Stripe for an active or trialing subscription and backfills
the pointer before repairing the mirror. If neither pointer exists, or no
entitled subscription can be verified, it returns 422 and does not update
Clerk.

### Cancellation

A canceled subscription, a missing mirror row, or an unreadable required
billing record continues to show Free even if stale Clerk metadata says Pro.

---

## Token TTL / Client-Side JWT

Clerk issues short-lived JWTs (default TTL: **60 seconds**). This project's
frontend reads plan from `GET /auth/me`, so JWT caching is not an issue for
end-users.

---

## Verifying the Update

```bash
# Confirm Clerk publicMetadata was patched
curl -s https://api.clerk.com/v1/users/<CLERK_USER_ID> \
  -H "Authorization: Bearer $CLERK_SECRET_KEY" | jq .public_metadata.plan

# Confirm the plan is visible to the user
curl -s https://<your-domain>/api/auth/me \
  -H "Cookie: __session=<clerk-session-token>" | jq .plan
```

---

## Test Coverage

**`src/__tests__/admin-sync-user-plan.test.ts`** (unit, all external I/O mocked)

*Suite 1 — POST /api/admin/sync-user-plan*
- Auth guard, input validation, user lookup, subscription guards
- Happy path response shape
- `clerkClient.users.updateUser` called with correct `publicMetadata.plan`
- `storage.upsertSubscription` called with `(subscriptionId, stripePayload, planName)`
- Neither Clerk update nor DB repair called for inactive subscriptions

*Suite 2 — GET /auth/me plan visibility*
- Webhook-gap: no Stripe pointers → known Clerk metadata plan returned ✓
- Pro Plus / Max override and code normalization
- DB-derived plan returned when active sub row exists ✓
- Free returned when both sources say free
- DB-derived paid plan overrides stale "free" Clerk metadata
- Required billing lookup failures fail closed without exposing raw errors

**`src/__tests__/storage-upsert-subscription.integration.test.ts`** (real DB)
- Creates minimal stripe schema (generated columns from `_raw_data`)
- Verifies INSERT populates `status`, `customer`, `metadata.planName` correctly
- Verifies upsert replaces `_raw_data` on conflict
- Verifies `getPlanName()` returns the paid tier for `active` and `trialing`
  subscriptions after `upsertSubscription` repairs the row

```bash
pnpm --filter @workspace/api-server test
```

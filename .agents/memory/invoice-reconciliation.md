---
name: Invoice-authoritative billing reconciliation
description: Rules for subscription credit grants, delayed Stripe mirrors, and renewal recovery.
---

Subscription credit grants must be keyed by the successful Stripe invoice ID. Webhook delivery, checkout confirmation, admin repair, queued retry, and startup reconciliation all compete on the same durable invoice grant record; user-level “has ever received credits” checks are not sufficient for renewals.

**Why:** A user can receive the first month’s allotment while a later renewal webhook is delayed or delivered before local identity/mirror state exists. Treating the invoice as the unit of work recovers only the missing renewal and makes retries safe.

**How to apply:** Resolve the local user and plan from the Stripe mirror or Stripe API, queue unresolved invoices durably, and never report successful processing for a payment that has not reached the invoice grant boundary. Keep cancellation entitlement checks separate from payment recovery.

## Live billing test boundary

The user confirmed Stripe is live. Billing regression tests must use sanitized fixtures and mocked external I/O, not live customer cancellations, upgrades, charges, or webhook replays. Balance repairs require separate explicit authorization.

**Why:** Tests and repairs must not change real customer billing or credits merely to verify a code fix.

**How to apply:** Keep account identifiers and free-text customer comments out of committed fixtures. Public catalog price/product identifiers may be retained when explicitly requested to reproduce a mapping issue.

## Invoice audit boundary

The invoice audit is report-only. Missing invoice grants and historical unkeyed allotments must never trigger automatic credit repairs. Scheduler activation requires separate approval.

Acknowledging a ledger exception suppresses its email alert only, never its printed finding or its underlying data. New findings for the same account must remain alertable.

**Why:** The user approved monitoring separately from billing mutations. An unmatched historical ledger entry shows uncertain payment linkage, not proof that credits should be granted or removed.

**How to apply:** Keep audit access read-only and independent of grant/reconciliation helpers. Notify on mismatches, distinguish potential excess from proven duplication, and retain invoice-keyed idempotency in repair paths.
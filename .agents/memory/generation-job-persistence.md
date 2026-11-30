---
name: Durable async-job persistence pattern
description: Durable design rules for async jobs that charge credits before doing background work.
---

## Pattern

Async jobs that expose status polling and charge a user before background work must persist their state in durable storage. Otherwise a process restart can strand the poller and lose the information needed to compensate the charge.

**Why:** Process memory cannot represent work that was interrupted, while a durable record can be reconciled after restart and can show the user a terminal failure instead of a permanent missing job.

**How to apply:** Store enough state to identify the owner, lifecycle status, result reference, error, charge amount, and compensation state. Reconcile non-terminal rows during startup, and keep failed compensations retryable.

Credit refunds need two independent safeguards: a persisted pending state and a database-enforced idempotency key for the refund ledger entry. Mark the job refunded only after the ledger operation succeeds; retrying after either operation fails must be safe and must not double-credit.

**Why:** The credit mutation and job-status update cannot share one transaction when they use separate helpers, so a crash can happen between them. Idempotency makes the retry safe, while the pending flag prevents a failed refund from disappearing.

**How to apply:** Use a stable job identifier as the refund idempotency key and a partial unique index on the relevant ledger transaction type. Treat the ledger write as the source of truth for whether a refund occurred.

For replace-in-place generated decks, use collision-resistant row identifiers and serialize the delete-plus-insert transaction with a database advisory lock keyed by the owner and pathway. Keep slow AI work outside that transaction.

**Why:** Timestamp-based identifiers collide under rapid requests, and concurrent replacements can interleave into duplicate or incomplete decks.

**How to apply:** Generate each inserted row ID independently with cryptographic randomness, acquire the lock inside the transaction, and release it automatically with the transaction.
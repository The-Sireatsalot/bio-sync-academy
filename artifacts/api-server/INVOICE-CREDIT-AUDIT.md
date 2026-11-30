# Read-only invoice credit audit (Stage 1)

Manual command:

```sh
pnpm --filter @workspace/api-server audit:invoice-credits
```

This reads the database selected by `DATABASE_URL`, using a dedicated pool with
`default_transaction_read_only=on` and one static SELECT. It does not import or
call grant/reconciliation helpers, run migrations, or start the API server.
Stripe access is `balance.retrieve` (mode check) and account-wide
`invoices.list(status=paid)`, paginated to completion. All calls are GETs.
Only subscription invoices are compared; one-time packs are excluded. This is
an audit comparison, not a decision that an unmatched invoice should be granted.

For a production audit without publishing or accessing the production connection
string, export the same SELECT using the platform's production read-only query
tool, label its environment `production`, then run:

```sh
pnpm --filter @workspace/api-server audit:invoice-credits --snapshot /tmp/invoice-credit-audit-production.json
```

The JSON snapshot contains `capturedAt`, `environment`, `users`, `grants`, and
`ledger`. Keep it outside the repository; it contains customer information.
Output identifies its source and capture time. Stripe is read live when the
command runs, so payments concurrent with snapshot capture may need a fresh audit.

Findings include missing invoice grant records, unlinked customers, owner
mismatches, grants without paid subscription invoices, unkeyed historical
allotments, duplicate ledger allotments, and net ledger/grant discrepancies.
Historical unkeyed entries are **potential excess**, not proven duplicate
payments. Counts are not hardcoded to any account or expected result.

Structured logs include all findings, including acknowledged ledger exceptions.
The small `ACKNOWLEDGED_LEDGER_ENTRY_IDS` list in `src/lib/invoiceCreditAudit.ts`
only affects reporting: matching ledger findings print `acknowledged: true` and
remain in `mismatchCount`. The report separately counts acknowledged and
unacknowledged findings. Only unacknowledged findings are included in the Gmail
summary, and an acknowledged-only result sends no email. Invoice-level findings
without that ledger entry ID are not suppressed. No ledger or balance rows are changed.
Delivery errors are logged, do not fail
the audit, and are not retried automatically (a lost response may have sent).
An incomplete Stripe scan fails without emailing false missing-payment findings.

## Scheduler

`FEATURE_INVOICE_CREDIT_AUDIT` defaults OFF. Only the exact value `true` enables
the daily timer at API startup; it never runs immediately. Each tick rechecks
the flag and overlapping runs are skipped. The scheduler was not enabled as part
of Stage 1. Replit's current documentation requires republishing for changed
deployment environment variables to take effect. An environment flag alone
therefore cannot provide the requested no-publish disable control. Do not enable
this scheduler until an appropriate runtime disable control is approved.

No schema, credit amounts, grant/deduction logic, invoice idempotency, Stripe sync
instance, webhook handling, or renewal behavior is changed by this audit.
Rollback: disable the flag, then remove the audit startup wiring and audit files.

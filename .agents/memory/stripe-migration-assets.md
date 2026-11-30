---
name: Stripe sync migration assets
description: Runtime asset requirement for the bundled stripe-replit-sync migration runner.
---

The Stripe sync migration runner resolves its SQL directory relative to the bundled API entrypoint and treats a missing directory as a successful no-op. Any build that bundles the runner must copy the package's migration assets beside the output entrypoint and fail the build if they are unavailable.

**Why:** A successful startup log can otherwise mask an absent `stripe` mirror schema until billing-aware admin queries run in production.

**How to apply:** When changing the API bundler or upgrading `stripe-replit-sync`, verify the published output contains the complete migration directory and that a clean startup reaches the expected migration version before relying on `stripe.accounts` or `stripe.subscriptions`. Release smoke checks should use a uniquely named temporary development database and compare the applied ledger count with the bundled SQL file count.
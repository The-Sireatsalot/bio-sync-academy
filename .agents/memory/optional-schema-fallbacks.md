---
name: Optional schema fallbacks
description: How optional database mirrors should degrade without hiding required data failures.
---

Optional database mirrors should be treated as an explicit capability, not as a blanket catch-all. A missing relation/schema for the optional mirror may use an identity-only fallback, but connection failures, malformed results, authorization errors, and required-table failures must remain errors with a stage label.

**Why:** A broad fallback can make a real database problem look like an empty or Free-only directory, while a fallback query that repeats required columns fails again and leaves the UI with an unhelpful generic error.

**How to apply:** Keep required identity reads separate from optional mirror joins, classify missing-schema errors by database code/message, validate result shapes, and make the response/UI safe without exposing raw SQL or stack traces.
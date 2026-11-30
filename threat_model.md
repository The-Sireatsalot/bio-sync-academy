# Threat Model

## Project Overview

Bio-Sync Academy is a public-facing nursing education SaaS with a React frontend and an Express API backed by PostgreSQL, Clerk authentication, Stripe billing, file uploads, and OpenAI-powered tutoring/generation. The production deployment is public, so all production-mounted `/api` routes should be treated as internet-reachable.

## Assets

- **User identities and sessions** — Clerk user identities, session cookies, and any fallback auth tokens control access to personal study state and paid features.
- **Private study data** — uploaded documents, generated pathways, review history, reminders, and progress data can reveal a student's learning materials and behavior.
- **Paid feature entitlements** — plan tier, usage limits, and billing-linked access determine who can consume MAIA, uploads, and generation capacity.
- **Financial and affiliate records** — Stripe customer/subscription identifiers, referral records, commissions, and payout-related data affect revenue and partner trust.
- **Application secrets and external service credentials** — Clerk keys, Stripe secrets, session secret, and AI provider credentials can be abused to impersonate users or spend money.

## Trust Boundaries

- **Browser to API** — all frontend state is untrusted; the API must authenticate, authorize, and validate every request.
- **Public to authenticated user boundary** — public content routes coexist with file, generation, review, preference, and billing APIs that must require a real user identity.
- **User to admin boundary** — admin and affiliate approval endpoints rely on server-side email-based privilege checks.
- **API to database** — the API has direct access to user data, affiliate records, progress, and billing-linked state.
- **API to external services** — the server calls Clerk, Stripe, FDA, and OpenAI-like services using privileged credentials.
- **Production to dev-only boundary** — mock auth helpers and sandbox artifacts are acceptable for development, but must not remain reachable from the public production deployment.

## Scan Anchors

- **Production entry points:** `artifacts/api-server/src/index.ts`, `artifacts/api-server/src/app.ts`, `artifacts/api-server/src/routes/`
- **Highest-risk code areas:** auth/session handling in `src/app.ts`, `src/routes/auth.ts`, `src/lib/auth.ts`, AI endpoints in `src/routes/educator.ts` and `src/routes/generation.ts`, billing/webhooks in `src/routes/stripe.ts` and `src/routes/affiliates.ts`
- **Surface split:** public routes include health, pricing, Stripe plan listing, referral tracking, affiliate apply, and webhooks; authenticated routes include files, generation, review, preferences, and most personalized study APIs; admin surfaces are `src/routes/admin.ts` and admin-only affiliate endpoints
- **Usually dev-only / ignore unless proven reachable:** `artifacts/mockup-sandbox/`; frontend-only feature flags are not authoritative for server-side enforcement decisions

## Threat Categories

### Spoofing

Production authentication is intended to come from Clerk, with session state as a supporting mechanism. The application must not accept development-only identities or bearer tokens on the public deployment, and every protected route must resolve identity from a production-safe source only.

### Tampering

Students can upload content, generate pathways, post community content, update preferences, and record study progress. The server must enforce ownership checks, progression rules, and paid-feature restrictions server-side rather than trusting frontend behavior or feature flags.

### Information Disclosure

Uploaded study documents, generated pathways, review items, and affiliate data are sensitive to their owners even if they are not regulated medical records. APIs must scope responses to the current authorized user and must not let shared fallback identities expose one user's state to another.

### Denial of Service

The public deployment exposes expensive operations including AI tutoring, file uploads, text extraction, and external API calls. Public or weakly protected endpoints must have authentication and abuse controls so attackers cannot drain API credits, fill temporary storage, or degrade service for legitimate students.

### Elevation of Privilege

Admin and paid-feature boundaries are central to this product. Server-side code must enforce admin checks independently of the client, and subscription-gated capabilities such as MAIA or generation must not be reachable by anonymous callers or by users bypassing intended account controls.
# Bio-Sync Academy

Nursing education platform — NCLEX question bank, AI study pathways, clinical tools, drug cards, community hub, and the MAIA AI tutor.

**Live site:** <https://biosyncacademy.com>

---

## ⚠️ Read this first if you're picking this up on Freebuff (or anywhere other than Replit)

This project was originally built and hosted on Replit. It now runs anywhere with **one** required setting: `DATABASE_URL`.

- **`PORT` and `BASE_PATH` are optional** and default to `8080`, `5173` and `/`.
- **PostgreSQL is required.** The API refuses to start without `DATABASE_URL`; run `pnpm db:push` once to create the schema.
- Install with **pnpm** — a guard in `package.json` rejects npm and yarn.
- Replit-specific packages (`@replit/*`, `stripe-replit-sync`) stay in the tree but are loaded lazily and skipped off Replit.
- Stripe falls back to plain `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` environment variables.

Full walkthrough: **[FREEBUFF.md](FREEBUFF.md)**.

---

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- **API:** Express 5 + pino (port from `$PORT`)
- **Frontend:** React 18/19 + Vite + react-router-dom + TanStack Query + Tailwind CSS 4
- **DB:** PostgreSQL + Drizzle ORM
- **Validation:** Zod v4, `drizzle-zod`
- **Build:** esbuild (CJS bundle for the API), Vite client + SSR build + prerender for the frontend

## Layout

```
artifacts/
  api-server/          Express API (all routes)
  bio-sync-academy/    React frontend (Vite)
  mockup-sandbox/      Dev-only component playground
lib/
  api-spec/            OpenAPI spec (source of truth for codegen)
  api-zod/             Generated Zod schemas
  api-client-react/    Generated React Query hooks
  db/                  Drizzle schema + pool
  integrations/        OpenAI / audio integrations
scripts/               Repo utility scripts (seeding, admin allowlist)
docs/                  Architecture + provider notes
.agents/memory/        Design decisions written down as you go — read these
```

## Getting it running locally

```bash
# 1. Install (pnpm only — there's a preinstall guard that refuses npm/yarn)
pnpm install

# 2. Start Postgres, then point DATABASE_URL at it (the only required variable)
export DATABASE_URL="postgresql://user:pass@localhost:5432/biosync"
pnpm run db:push                          # create the schema

# 3. Both servers at once (API :8080, web :5173)
pnpm run dev
```

Run them separately if you prefer: `pnpm run dev:api` and `pnpm run dev:web`.
Neither needs `PORT` or `BASE_PATH`; they default to 8080/5173 and `/`.

Other useful commands:

```bash
pnpm run typecheck                                  # all packages
pnpm run build                                      # typecheck + build
pnpm --filter @workspace/api-spec run codegen       # regenerate API hooks + Zod schemas
```

---

## Environment variables

### Required to boot

Only `DATABASE_URL`. `PORT` and `BASE_PATH` are optional and default sensibly.

| Variable | Notes |
|---|---|
| `DATABASE_URL` | **The only required variable.** PostgreSQL connection string; the API exits without it. |
| `PORT` | Optional. API defaults to `8080`, web dev server to `5173`. Set explicitly if your host assigns one. |
| `BASE_PATH` | Optional. Defaults to `/`. Set it only for a sub-path deployment. |
| `SESSION_SECRET` | Used by `express-session`. Set it to anything random in dev. |
| `NODE_ENV` | `development` locally, `production` when deployed. |

### Required for real features

| Variable | What it powers |
|---|---|
| `AI_INTEGRATIONS_OPENAI_API_KEY` | MAIA tutor, pathway generation, question-bank generation |
| `AI_INTEGRATIONS_OPENAI_BASE_URL` | OpenAI-compatible endpoint (defaults to OpenAI; can point at any compatible API) |
| `STRIPE_SECRET_KEY` *or* `STRIPE_SK` | Billing / subscriptions |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signature verification |
| `CLERK_PUBLISHABLE_KEY` | Sign-in (Clerk). Falls back to mock "Dev Login" when unset in development. |
| `MAX_TIER_EMAILS` | Comma-separated emails that get comped the Max tier |
| `RECRAFT_API_TOKEN` | AI image generation for study material |

### Optional feature flags

| Variable | Default | Effect |
|---|---|---|
| `FEATURE_PATHWAYS_PUBLIC` | `false` | Exposes community pathways publicly |
| `FEATURE_MODEL_INQUIRIES` | `false` | Turns on the 3D-model storefront inquiries |
| `FEATURE_INVOICE_CREDIT_AUDIT` | `false` | Invoice credit reconciliation job |
| `AI_KILL_SWITCH` | — | Hard-disables AI calls (useful for cheap local runs) |
| `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_PLUS_MONTHLY`, `STRIPE_PRICE_MAX_MONTHLY` | placeholders | Subscription price IDs |
| `STRIPE_PRICE_PACK_*` | placeholders | Credit pack price IDs |

> **Note on AI + Stripe without Replit:** the code reads `AI_INTEGRATIONS_OPENAI_*` and `STRIPE_*` from plain env vars, so you don't need Replit's connectors. Just set the variables.

---

## Known Replit couplings (and what they do now)

These are safe to leave alone — they degrade gracefully — but you should know they exist:

1. **`@replit/connectors-sdk`** — the API uses it for outgoing email (invoice audits, model order notifications). In `src/lib/modelInquiryEmail.ts` it's imported lazily and wrapped in a try/catch, so missing it just skips email.
2. **`stripe-replit-sync`** — keeps a local mirror of Stripe state. Falls back to `STRIPE_SECRET_KEY`.
3. **`@replit/vite-plugin-*` (cartographer, dev-banner, runtime-error-modal)** — dev-only Vite plugins. The runtime-error overlay is imported lazily and only when `REPL_ID` is set, so a build off Replit works even if the package is missing. Cartographer and the dev banner are likewise guarded behind `REPL_ID`.
4. **`REPLIT_CONNECTORS_HOSTNAME` / `REPL_IDENTITY` / `WEB_REPL_RENEWAL`** — the old connector auth path. Unset on a new host, so the code skips straight to env vars.
5. **`.replit` / `.replitignore`** — Replit's own deploy config. Kept for history; ignore them.

## Deploying elsewhere

The production build is:

```bash
PORT=8080 BASE_PATH=/ pnpm run build
```

Then serve `artifacts/bio-sync-academy/dist/public` (static) and run the API bundle from `artifacts/api-server/dist/index.mjs`. A Node host with a Postgres add-on and a reverse proxy is enough. Anything that supplies `PORT`, `BASE_PATH`, `DATABASE_URL`, and the AI/Stripe keys will work.

## Feature notes

- **MAIA is a floating bubble, not a nav item.** It lives in the Layout (`#maia-bubble-btn`) so it's available on every page. Never add it to the navbar.
- **Tier limits are enforced server-side** (Free / Pro / Pro Plus / Max), with per-day MAIA limits, monthly generation limits, and document slot caps.
- **"Teach Me" is intentionally disabled** on NCLEX, blocked three ways.
- **Auth is dual-mode:** mock "Dev Login" in development, Clerk in production.
- **`.agents/memory/`** holds the real design decisions (auth flows, AI pipeline caps, tier patterns). Read it before rewriting a subsystem — most gotchas are already written down there.

## Missing assets

`artifacts/bio-sync-academy/public/videos/pediatric-lecture.mp4` (195 MB) was too large for GitHub and is **not** in this repo. Drop it back into that folder if you need the Pediatrics lecture video to play.

## Credits

Built for nursing students preparing for the NCLEX. MIT-licensed unless noted otherwise.

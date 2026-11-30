# Bio-Sync Academy

A full-featured nursing education SaaS platform — NCLEX question bank, AI-powered study pathways, clinical tools, drug cards, community hub, and MAIA AI tutor.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/bio-sync-academy run dev` — run the frontend (dynamic port)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + pino logging
- Session: express-session + SESSION_SECRET
- DB: PostgreSQL + Drizzle ORM
- Frontend: React 18 + Vite + react-router-dom v6 + @tanstack/react-query + Tailwind CSS
- Validation: Zod (`zod/v4`), `drizzle-zod`
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/api-server/src/routes/` — all API route modules
- `artifacts/api-server/src/routes/index.ts` — router mounting
- `artifacts/bio-sync-academy/src/pages/` — all frontend pages
- `artifacts/bio-sync-academy/src/components/layout/` — Navbar, Layout, MAIA bubble
- `artifacts/bio-sync-academy/src/contexts/AuthContext.tsx` — mock auth + user state
- `artifacts/bio-sync-academy/src/lib/api.ts` — all API call helpers

## Architecture decisions

- **Mock auth first**: Dev Login button (visible in development) sets a mock session. Real Google OAuth added after core platform is complete.
- **MAIA = floating bubble, NOT a nav item**: MAIA lives at `id="maia-bubble-btn"` in the Layout footer-right. Never add MAIA to the navbar.
- **Tier limits enforced server-side**: Free/Pro/Pro Plus/Max tiers with per-day MAIA limits, monthly generation limits, and document slot caps.
- **"Teach Me" mode is intentionally disabled** on NCLEX with 3-layer blocking: `disabled` attr, `pointer-events-none` CSS, `preventDefault` onClick.
- **Files/Generation routes use in-memory state** until real storage (Postgres/object store) is wired.

## Product

**Bio-Sync Academy** helps nursing students pass the NCLEX and build clinical competence through:
- **NCLEX Practice** — 270-question adaptive bank (free & unlimited), category/difficulty filters, rationale, MAIA contextual button
- **Study Pathways** — Duolingo-style courses with lessons + quizzes (cardiovascular pharmacology, therapeutic communication, etc.)
- **MAIA AI Tutor** — Floating chat bubble everywhere; dedicated page at `/maia`; General Mode + Study Mode (RAG-grounded)
- **Document Library** — Upload PDFs/slides, AI generates a study pathway + question deck (tier-gated slots)
- **Flashcards** — 6 spaced-repetition decks covering procedures, pharmacology, fundamentals
- **Clinical Tools** — Drug-drug interaction checker, dosing calculator, scenario generator
- **Procedures Library** — 22 category nursing procedure guides
- **Discovery Hub** — Browse community-generated pathways with ratings/votes
- **Community** — Forums, blog, teams/cohorts
- **Pricing** — Free $0 / Pro $29.99 / Pro Plus $59.99 / Max $79.99

## Tier limits

| Tier | MAIA/day | Pathways/mo | Docs | Publish |
|---|---|---|---|---|
| Free | 2 | 1 | 3 | 1/mo |
| Pro | 20 | 5 | 20 | 10/mo |
| Pro Plus | 50 | 20 | 100 | Unlimited |
| Max | 150 | 50 | Unlimited | Unlimited |

## Admin emails

- `crusius00@gmail.com`
- `chad.l.lewis@endgameenhancements.com`
- `christian.c.lewis@endgameenhancements.com`

## User preferences

- Design: dark bg-[#070B14], card bg-[#0D1422], border-[#1B2331], gold #D1A84B, muted #8A9BB0, purple-600 (MAIA)
- No emojis in UI (use Lucide icons instead)
- All pages export a default function component
- Never use `console.log` in server code — use `req.log` / pino logger

## Gotchas

- Proxy routes requests by path — always test via `localhost:80/path`, not the service port directly
- Frontend uses `BASE_URL` prefix from Vite for all API calls
- Drug Cards page removed from nav (persistent crashes) — accessible via direct URL only
- `pnpm run dev` at workspace root doesn't work — use individual filters or workflows
- Session secret is `SESSION_SECRET` env var (already set)

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- Docs extracted to `/tmp/bsa-docs/` (BIO-SYNC-ACADEMY-COMPLETE.md, MIGRATION_PHASES.md, TIER_LOGIC.md, NCLEX_RELAUNCH_PLAN.md, HYPERANALYSIS.md, STRATEGY.md, RELEASE_PLAN.md)

# SEO Strategy

## In scope
- Public marketing and product routes: `/`, `/pricing`, `/maia`, `/nclex`, `/clinical`, `/drugs`, `/knowledge-web`, `/nclex-pharmacology-study`
- Public community/content routes: `/blog`, `/blog/:id`, `/discovery`, `/discovery/:slug`, `/community`, `/community/thread/:slug`, `/community/profile/:userId`, `/learn`, `/learn/:slug`, `/marketplace`, `/marketplace/:slug`, `/affiliate`
- Public policy routes: `/privacy`, `/terms`, `/refund`

## Out of scope
- Authenticated account and app surfaces: `/account`, `/files`, `/review`, `/notifications`, `/teams`, `/affiliate/dashboard`, `/admin`
- Authentication flows: `/sign-in`, `/sign-up`
- Dev-only mockup sandbox artifacts

## Target audience
- Nursing students preparing for NCLEX
- Learners seeking clinical study tools, drug references, and AI tutoring

## Primary keywords
- NCLEX practice questions
- nursing study platform
- AI nursing tutor
- nursing drug cards
- clinical nursing tools
- NCLEX pharmacology study guide

## Notes
- Frontend uses React 18 + Vite + React Router with `react-helmet-async`.
- Public SEO delivery is now hybrid: the build runs a client build, an SSR build, and `scripts/prerender.mjs` to emit static HTML for many top-level public routes and blog posts.
- Remaining SEO risk is concentrated on public detail URLs that still fall outside the current SSR/prerender route table, plus placeholder content that is being exposed as indexable public pages.
- `public/robots.txt`, `public/sitemap.xml`, and `public/llms.txt` now exist and should stay synchronized with actual prerendered/public URLs.

## Dismissed categories
- None yet.

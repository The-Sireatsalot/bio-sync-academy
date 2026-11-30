# Running this on Freebuff

Ten minutes from clone to a working app. Only **one** thing is strictly required: a PostgreSQL database.

Live site for reference: <https://biosyncacademy.com>

---

## 1. Clone and install

```bash
git clone https://github.com/The-Sireatsalot/bio-sync-academy.git
cd bio-sync-academy
npm i -g pnpm          # this repo is pnpm-only; npm install is blocked on purpose
pnpm install
```

`pnpm install` takes about a minute and needs no configuration.

## 2. Give it a database

Either point at a managed Postgres (Neon, Supabase, Railway, Render) and copy its connection string,
or run one locally:

```bash
docker run -d --name biosync-db -p 5432:5432 \
  -e POSTGRES_PASSWORD=postgres postgres:16
```

## 3. Create `.env`

```bash
cp .env.example .env
```

Then set **`DATABASE_URL`** and nothing else is mandatory:

```ini
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/biosync
```

Create the tables once:

```bash
pnpm db:push
```

## 4. Run it

```bash
pnpm dev
```

That launches the API on `:8080` and the web app on `:5173`. Open <http://localhost:5173>.

Prefer separate terminals?

```bash
pnpm dev:api    # API on :8080
pnpm dev:web    # web app on :5173
```

`PORT`, `BASE_PATH`, and every other variable now have working defaults, so the two commands above
run without any environment setup beyond the database.

## What runs without extra keys

- **No AI key** — the site, question bank, and navigation all work. MAIA chat and AI pathway
  generation will not answer; they need `AI_INTEGRATIONS_OPENAI_API_KEY` and
  `AI_INTEGRATIONS_OPENAI_BASE_URL` (any OpenAI-compatible endpoint works).
- **No Clerk key** — a "Dev Login" button appears instead of real sign-in. Expected locally.
- **No Stripe key** — the pricing page renders; checkout and billing pages do not.
- **Video** — `public/videos/pediatric-lecture.mp4` (195 MB) is not in the repo because GitHub
  refuses files that large. The Pediatrics page renders without it; drop a file at that path
  locally if you want the lecture to play.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `DATABASE_URL must be set` | No database configured | Set `DATABASE_URL` in `.env` |
| `relation "..." does not exist` | Tables never created | Run `pnpm db:push` |
| `Use pnpm instead` on install | The preinstall guard blocks npm/yarn | Use `pnpm` |
| Port already in use | Something else on 8080/5173 | `PORT=8090 pnpm dev:api`, `pnpm dev:web -- --port 5174` |
| Dev Login button appears | `CLERK_PUBLISHABLE_KEY` unset | Expected in local dev |
| MAIA returns an error | No AI credentials | Set the two `AI_INTEGRATIONS_OPENAI_*` variables |

## Deploying

```bash
pnpm build
```

Static assets land in `artifacts/bio-sync-academy/dist/public`; the API bundle is
`artifacts/api-server/dist/index.mjs`. Any Node host with Postgres works — set `PORT` in the host's
environment and it will bind to it.

## Where to read the code

| Path | What it is |
|---|---|
| `artifacts/bio-sync-academy` | React + Vite frontend (pages, components, hooks) |
| `artifacts/api-server` | Express 5 API (routes, Stripe, auth, question bank I/O) |
| `lib/db` | Drizzle schema and connection |
| `lib/api-spec`, `lib/api-zod`, `lib/api-client` | Shared OpenAPI contract + generated types |
| `scripts` | One-off jobs (seed products, generate question bank) |
| `docs`, `replit.md` | Architecture notes and feature inventory |

## Notes for whoever picks this up on Freebuff

This project started life on Replit. Anything tied to Replit is now optional:

- **Stripe** reads `REPLIT_CONNECTORS_HOSTNAME`, but falls straight through to `STRIPE_SECRET_KEY`
  and `STRIPE_WEBHOOK_SECRET` when that is absent. Set those two and billing works here.
- **Email** (invoice credit audit, model orders) uses `@replit/connectors-sdk`. Those are admin-only
  paths; everything else works without them. If you need that email, swap it for a normal SMTP or
  API-key sender in `artifacts/api-server/src/lib/`.
- **Vite plugins** (`@replit/vite-plugin-*`) are loaded if installed and skipped if not.
- **`.replit` / `replit.md`** are leftovers documenting the original layout; nothing depends on them.

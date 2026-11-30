# Running this on Freebuff

This project was built on Replit. It now runs off Replit with **one** required setting — a Postgres connection string — and nothing else.

## 1. Clone and install

```bash
git clone https://github.com/The-Sireatsalot/bio-sync-academy.git
cd bio-sync-academy
npm i -g pnpm
pnpm install
```

Use **pnpm, not npm or yarn**. A `preinstall` guard in `package.json` deliberately fails the install otherwise. This is not a bug to work around.

## 2. Get a database

The API will not start without PostgreSQL.

- Managed is easiest: Neon, Supabase, or Railway — copy the connection string.
- Locally, if you have Docker:

```bash
docker run -d --name biosync-pg -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16
```

Then create the schema once:

```bash
pnpm db:push
```

## 3. Set environment variables

```bash
cp .env.example .env
```

Only `DATABASE_URL` is required:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/biosync
```

Everything else is optional and degrades gracefully:

- No AI key → MAIA and pathway generation won't answer; the site still loads.
- No Stripe key → pricing pages render; checkout won't work.
- No `CLERK_PUBLISHABLE_KEY` → a "Dev Login" button appears instead of real auth.

`PORT` and `BASE_PATH` are no longer required — they default to `8080` (API), `5173` (web) and `/`.

## 4. Run it

```bash
pnpm dev
```

That launches the API and the web app together (via `scripts/dev-freebuff.sh`). Open <http://localhost:5173>.

Run them separately if you prefer:

```bash
pnpm dev:api    # API on :8080
pnpm dev:web    # web on :5173
```

## Common failures

| Symptom | Cause | Fix |
|---|---|---|
| `Use pnpm instead` on install | `preinstall` guard | Install with pnpm |
| `DATABASE_URL must be set` | No database configured | Set `DATABASE_URL`, then `pnpm db:push` |
| Tables missing / 500s on API | Schema never pushed | `pnpm db:push` |
| "Dev Login" instead of real sign-in | Clerk key unset | Expected in dev; set `CLERK_PUBLISHABLE_KEY` for real auth |
| Freebuff "read-only filesystem" | It expects `PORT` to be provided by the platform | The app now defaults `PORT`; if your host injects its own, honour it |

## Production build

```bash
pnpm build
```

- Web assets → `artifacts/bio-sync-academy/dist/public`
- API bundle → `artifacts/api-server/dist/index.mjs`

Run the API with `pnpm start`. Any Node host with Postgres works; point a static host at the web output and proxy `/api` to the API.

## Known gaps

- `artifacts/bio-sync-academy/public/videos/pediatric-lecture.mp4` is **not** in the repo — it is 195 MB, over GitHub's limit. Add it locally if you need the Pediatrics video.
- Stripe credentials fall back to plain `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` env vars outside Replit. Replit's connector proxy is only used when its env vars are present.
- Email features use Replit's connector SDK and simply no-op outside Replit unless you wire your own provider.

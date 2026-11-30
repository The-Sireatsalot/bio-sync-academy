# Running this on Freebuff

Short version, in order. Should take under ten minutes.

## 1. Clone and install

```bash
git clone https://github.com/The-Sireatsalot/bio-sync-academy.git
cd bio-sync-academy
npm i -g pnpm     # the repo refuses npm install — pnpm only
pnpm install
```

## 2. Get a database

You need PostgreSQL. Any of these work:

- A managed Postgres (Neon, Supabase, Railway) — easiest, just grab the connection string.
- A local container: `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16`

## 3. Set your environment

```bash
cp .env.example .env
```

Then edit `.env` — the three that actually matter to boot:

- `PORT` — leave at `8080` unless something else is using it
- `BASE_PATH` — leave as `/`
- `DATABASE_URL` — your Postgres string

Everything else is optional. No AI key means MAIA and pathway generation won't answer, but the site still loads. No Stripe key means pricing pages render but checkout won't work.

## 4. Run it

```bash
bash scripts/dev-freebuff.sh
```

That starts the API on :8080 and the web app on :5173. Open <http://localhost:5173>.

If you'd rather run them separately:

```bash
PORT=8080 pnpm --filter @workspace/api-server run dev
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/bio-sync-academy run dev
```

## Things that will bite you

| Symptom | Cause | Fix |
|---|---|---|
| `PORT environment variable is required` | Both servers hard-fail without it | Set `PORT` for each process |
| `BASE_PATH environment variable is required` | Vite config demands it | Set `BASE_PATH=/` |
| API exits immediately | No `DATABASE_URL` | Set it, then `pnpm --filter @workspace/db run push` |
| `Use pnpm instead` on install | Preinstall guard blocks npm/yarn | Use pnpm |
| Dev Login appears instead of Clerk | `CLERK_PUBLISHABLE_KEY` unset | That's expected in dev; set the key for real auth |

## Deploying

```bash
PORT=8080 BASE_PATH=/ pnpm run build
```

Static output lands in `artifacts/bio-sync-academy/dist/public`; the API bundle is `artifacts/api-server/dist/index.mjs`. Any Node host with Postgres works.

## What's missing

`public/videos/pediatric-lecture.mp4` is not in the repo — it's 195 MB, over GitHub's limit. Add it back locally if you need the Pediatrics video.

#!/usr/bin/env bash
# Boots API + web together for local development. Requires .env (see .env.example).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a; . ./.env; set +a
fi

: "${PORT:=8080}"
: "${BASE_PATH:=/}"
: "${WEB_PORT:=5173}"
if [ -z "${DATABASE_URL:-}" ]; then
  cat >&2 <<'MSG'
DATABASE_URL is not set, so the API will exit on startup.

  1. Start Postgres, e.g.
       docker run -d --name biosync-db -p 5432:5432 \
         -e POSTGRES_PASSWORD=postgres postgres:16
  2. Put this line in .env:
       DATABASE_URL=postgresql://postgres:postgres@localhost:5432/biosync
  3. Create the schema:  pnpm db:push

The web app still runs without a database; the API will retry on restart.
MSG
fi

export PORT BASE_PATH
export VITE_API_URL="${VITE_API_URL:-http://localhost:$PORT}"

cleanup() { kill 0 2>/dev/null || true; }
trap cleanup EXIT INT TERM

pnpm --filter @workspace/api-server run dev &
pnpm --filter @workspace/bio-sync-academy exec vite --port "$WEB_PORT" &

wait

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
: "${DATABASE_URL:?DATABASE_URL is not set. Copy .env.example to .env and fill it in.}"

export PORT BASE_PATH
export VITE_API_URL="${VITE_API_URL:-http://localhost:$PORT}"

cleanup() { kill 0 2>/dev/null || true; }
trap cleanup EXIT INT TERM

pnpm --filter @workspace/api-server run dev &
pnpm --filter @workspace/bio-sync-academy exec vite --port "$WEB_PORT" &

wait

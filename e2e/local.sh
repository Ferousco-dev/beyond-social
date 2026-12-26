#!/usr/bin/env bash
# The whole product on this machine with nothing downloaded and nothing spent:
# a throwaway Postgres, a stand-in for Supabase sign-in and storage, the fake
# providers and the API. No .env file is read, so the live services cannot be
# reached, except by "real", which reads three provider keys and nothing else. Sign-in codes appear at http://127.0.0.1:54321/mail.
#
#   e2e/local.sh up      build and start everything, keeping what was there
#   e2e/local.sh down    stop everything
#   e2e/local.sh real    the same data with the real video AI: THIS SPENDS MONEY.
#                        Asks for any key missing from server/.env, and saves none.
#                        "up" goes back to practice.
#   e2e/local.sh fresh   throw the database and files away, then start
#
# Then start the site: the "web-local" entry in .claude/launch.json, or
#   e2e/local.sh web
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/e2e/.state/local"
PG="${PG_BIN:-/opt/homebrew/opt/postgresql@16/bin}"
PG_PORT=55433
DB=bs_local_test
WEB_PORT=3002
DSN="postgres://postgres@localhost:$PG_PORT/$DB?sslmode=disable"
JWT_SECRET=local-only-not-a-real-secret-0123456789
SERVICE_KEY=local-only-service-key
export LC_ALL=en_US.UTF-8
mkdir -p "$STATE/files"

wait_for() {
  for _ in $(seq 60); do
    curl -fsS -o /dev/null "$2" 2>/dev/null && { echo "ready: $1"; return 0; }
    sleep 1
  done
  echo "timed out waiting for $1" >&2
  tail -30 "$STATE"/*.log >&2
  return 1
}

start_bg() {
  local name="$1"; shift
  nohup "$@" >"$STATE/$name.log" 2>&1 &
  echo $! >"$STATE/$name.pid"
}

stop_apps() {
  for name in api fake supabase; do
    if [ -f "$STATE/$name.pid" ]; then
      kill "$(cat "$STATE/$name.pid")" 2>/dev/null || true
      rm -f "$STATE/$name.pid"
    fi
  done
}

stop_pg() { [ -f "$STATE/pg/postmaster.pid" ] && "$PG/pg_ctl" -D "$STATE/pg" -m fast stop >/dev/null || true; }

# Keys go in through the environment, never the command line, where any program could list them.
start_api() (
  if [ "$1" = practice ]; then
    KIE_API_KEY=fake APIFY_API_TOKEN=fake GEMINI_API_KEY=fake E2E_FAKE_PROVIDERS=http://127.0.0.1:8090
  fi
  for name in $(compgen -e); do
    case "$name" in PATH|HOME|LC_ALL) ;; *) export -n "${name?}" ;; esac
  done
  export KIE_API_KEY APIFY_API_TOKEN GEMINI_API_KEY
  if [ "$1" = practice ]; then export E2E_FAKE_PROVIDERS; fi
  export APP_ENV=development PORT=8080 LOG_LEVEL=info DATABASE_URL="$DSN"
  export SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY="$SERVICE_KEY" SUPABASE_JWT_SECRET="$JWT_SECRET"
  export WEBSOCKET_ALLOWED_ORIGINS="http://localhost:$WEB_PORT" ADMIN_EMAILS=admin@local.test SOCIAL_SANDBOX=true
  export APP_ENCRYPTION_KEY="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
  start_bg api "$STATE/bin/api"
)

ask_key() {
  local value
  read -rsp "$2 key (hidden): " value </dev/tty
  echo
  value="${value//[[:space:]]/}"
  [ -n "$value" ] || { echo "No $2 key typed. Nothing was changed." >&2; exit 1; }
  printf -v "$1" %s "$value"
}

# One line of server/.env, and only that line: the rest of it points at the live site.
saved_key() {
  local value
  value="$(sed -n "s/^$1=//p" "$ROOT/server/.env" 2>/dev/null | tail -1 | tr -d "\"'[:space:]")"
  if [ -n "$value" ]; then printf -v "$1" %s "$value"; else ask_key "$1" "$2"; fi
}

real() {
  curl -fsS -o /dev/null http://127.0.0.1:54321/health 2>/dev/null || { echo "Run e2e/local.sh up first." >&2; exit 1; }
  saved_key KIE_API_KEY kie.ai
  saved_key GEMINI_API_KEY Gemini
  saved_key APIFY_API_TOKEN Apify
  if [ -f "$STATE/api.pid" ]; then kill "$(cat "$STATE/api.pid")" 2>/dev/null || true; fi
  for _ in $(seq 20); do curl -fsS -o /dev/null http://127.0.0.1:8080/health 2>/dev/null || break; sleep 1; done
  start_api real
  wait_for "API" http://127.0.0.1:8080/health
  echo "REAL mode: every video made now spends kie credits. Go back with: e2e/local.sh up"
}

up() {
  stop_apps
  [ -d "$STATE/pg" ] || "$PG/initdb" -D "$STATE/pg" -U postgres -A trust >/dev/null
  [ -f "$STATE/pg/postmaster.pid" ] || "$PG/pg_ctl" -D "$STATE/pg" -o "-p $PG_PORT -k /tmp -c listen_addresses=localhost" -l "$STATE/pg.log" -w start >/dev/null
  "$PG/psql" -h localhost -p "$PG_PORT" -U postgres -Atc "select 1 from pg_database where datname='$DB'" | grep -q 1 || "$PG/createdb" -h localhost -p "$PG_PORT" -U postgres "$DB"

  (cd "$ROOT/server" && go build -o "$STATE/bin/" ./cmd/api ./cmd/fakeproviders ./cmd/localsupabase)
  start_bg fake "$STATE/bin/fakeproviders" -addr 127.0.0.1:8090
  start_bg supabase env -i PATH="$PATH" DATABASE_URL="$DSN" SUPABASE_JWT_SECRET="$JWT_SECRET" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_KEY" \
    "$STATE/bin/localsupabase" -addr 127.0.0.1:54321 -files "$STATE/files"
  wait_for "fake providers" http://127.0.0.1:8090/health
  wait_for "sign-in and storage" http://127.0.0.1:54321/health
  start_api practice
  wait_for "API" http://127.0.0.1:8080/health
  echo "codes: http://127.0.0.1:54321/mail"
}

web() {
  export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=local-only-anon-key
  export NEXT_PUBLIC_API_URL=http://localhost:8080 NEXT_PUBLIC_APP_URL="http://localhost:$WEB_PORT"
  exec pnpm --dir "$ROOT/client" exec next dev -p "$WEB_PORT"
}

case "${1:-}" in
  up) up ;;
  real) real ;;
  down) stop_apps; stop_pg ;;
  fresh) stop_apps; stop_pg; rm -rf "$STATE/pg" "$STATE/files"; mkdir -p "$STATE/files"; up ;;
  web) web ;;
  *) echo "usage: e2e/local.sh up|real|down|fresh|web" >&2; exit 2 ;;
esac

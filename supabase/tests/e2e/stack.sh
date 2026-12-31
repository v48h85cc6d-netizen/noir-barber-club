#!/usr/bin/env bash
# LOCAL TEST ONLY — a throwaway, Supabase-like backend for testing the website in Supabase mode
# without a Supabase project: PostgreSQL (+ the Supabase stand-in shim, the real migrations and
# seeds), PostgREST (the API server Supabase runs) and a small gateway with a mock Auth server.
#
#   bash supabase/tests/e2e/stack.sh start [workdir]   → prints the workdir; its env file has the URLs/keys
#   bash supabase/tests/e2e/stack.sh stop  <workdir>
#
# Passwords, the JWT secret and the database password are random for every run and stay in the
# temporary workdir. Nothing here talks to Supabase or the internet (except, once, downloading
# PostgREST if POSTGREST_BIN is not set).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
supa="$(cd "$here/../.." && pwd)"
cmd="${1:-start}"

PG_PORT="${PG_PORT:-55432}"
REST_PORT="${REST_PORT:-54329}"
GATEWAY_PORT="${GATEWAY_PORT:-54321}"

if [ "$cmd" = stop ]; then
  work="${2:?workdir}"
  for p in $(cat "$work/pids" 2>/dev/null); do kill "$p" 2>/dev/null || true; done
  PGBIN="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
  pgdir="$(cat "$work/pgdir" 2>/dev/null || true)"
  if [ -n "$pgdir" ]; then
    if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$PGBIN/pg_ctl" -D "$pgdir/data" -m immediate stop >/dev/null 2>&1 || true
    else "$PGBIN/pg_ctl" -D "$pgdir/data" -m immediate stop >/dev/null 2>&1 || true; fi
    rm -rf "$pgdir"
  fi
  rm -rf "$work"
  echo "stopped"
  exit 0
fi

work="${2:-$(mktemp -d)}"
mkdir -p "$work"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
# the database directory must be reachable by the postgres user: a fresh one in the system temp dir
pgdir="$(mktemp -d /tmp/yb-e2e-pg.XXXXXX)"
echo "$pgdir" >"$work/pgdir"
[ "$(id -u)" = 0 ] && chown postgres "$pgdir"
as_pg "$PGBIN/initdb" -D "$pgdir/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
# the shop's business dates are Skopje dates; the server zone stays UTC like on Supabase
as_pg "$PGBIN/pg_ctl" -D "$pgdir/data" -o "-p $PG_PORT -c listen_addresses=127.0.0.1 -k $pgdir -c timezone=UTC" -l "$pgdir/log" start >/dev/null
db() { "$PGBIN/psql" -h 127.0.0.1 -p "$PG_PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q "$@"; }
for i in $(seq 1 30); do db -c 'select 1' >/dev/null 2>&1 && break; sleep 0.3; done

db -f "$supa/tests/00_supabase_shim.sql"
for m in "$supa"/migrations/*.sql; do db -f "$m"; done
db -f "$supa/seed/001_reference_data.sql" >/dev/null

rnd() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
JWT_SECRET="$(rnd 48)"
DB_PW="$(rnd 24)"
YUSUF_ID="$(cat /proc/sys/kernel/random/uuid)"
BESIR_ID="$(cat /proc/sys/kernel/random/uuid)"
YUSUF_PW="Y-$(rnd 16)"
BESIR_PW="B-$(rnd 16)"

# the two staff logins (in Supabase they are created under Authentication → Users), then seed 002 links them
db -c "insert into auth.users (id, email) values ('$YUSUF_ID', 'yusuf@icloud.com'), ('$BESIR_ID', 'besir@icloud.com')"
db -f "$supa/seed/002_link_staff_accounts.sql" >/dev/null
# PostgREST logs in as "authenticator" and switches to anon / authenticated per request (as on Supabase)
db -c "create role authenticator login noinherit password '$DB_PW'; grant anon, authenticated to authenticator;"

POSTGREST_BIN="${POSTGREST_BIN:-$work/postgrest}"
if [ ! -x "$POSTGREST_BIN" ]; then
  curl -fsSL https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz | tar -xJ -C "$work"
  POSTGREST_BIN="$work/postgrest"
fi
cat >"$work/postgrest.conf" <<EOF
db-uri = "postgres://authenticator:$DB_PW@127.0.0.1:$PG_PORT/postgres"
db-schemas = "public"
db-anon-role = "anon"
db-extra-search-path = "public, extensions"
db-max-rows = 1000
jwt-secret = "$JWT_SECRET"
server-host = "127.0.0.1"
server-port = $REST_PORT
EOF
"$POSTGREST_BIN" "$work/postgrest.conf" >"$work/postgrest.log" 2>&1 &
echo $! >"$work/pids"

export JWT_SECRET GATEWAY_PORT
export REST_URL="http://127.0.0.1:$REST_PORT"
export E2E_USERS="[{\"id\":\"$YUSUF_ID\",\"email\":\"yusuf@icloud.com\",\"password\":\"$YUSUF_PW\"},{\"id\":\"$BESIR_ID\",\"email\":\"besir@icloud.com\",\"password\":\"$BESIR_PW\"}]"
ANON_KEY="$(node "$here/gateway.mjs" --anon-key)"
node "$here/gateway.mjs" >"$work/gateway.log" 2>&1 &
echo $! >>"$work/pids"

for i in $(seq 1 50); do curl -fs -H "apikey: $ANON_KEY" "http://127.0.0.1:$GATEWAY_PORT/rest/v1/services?select=id" >/dev/null 2>&1 && break; sleep 0.3; done

umask 077
cat >"$work/env" <<EOF
VITE_SUPABASE_URL=http://127.0.0.1:$GATEWAY_PORT
VITE_SUPABASE_ANON_KEY=$ANON_KEY
E2E_PSQL="$PGBIN/psql -h 127.0.0.1 -p $PG_PORT -U postgres -d postgres -X -q -tA"
E2E_YUSUF_PW=$YUSUF_PW
E2E_BESIR_PW=$BESIR_PW
E2E_YUSUF_ID=$YUSUF_ID
E2E_BESIR_ID=$BESIR_ID
EOF
echo "$work"

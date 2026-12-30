#!/usr/bin/env bash
# Installs the migrations + seed on a throwaway local PostgreSQL (with a Supabase stand-in) and runs
# every test. Nothing here connects to Supabase. Usage: bash supabase/tests/run.sh
set -euo pipefail
if [ "$(id -u)" = 0 ]; then   # PostgreSQL refuses to run as root
  tmp="$(mktemp -d)"; cp -r "$(cd "$(dirname "$0")/.." && pwd)/." "$tmp/"; chown -R postgres "$tmp"
  exec runuser -u postgres -- bash "$tmp/tests/run.sh"
fi
here="$(cd "$(dirname "$0")" && pwd)"
dir="$(mktemp -d)"
trap 'pg_ctl -D "$dir" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
PGBIN="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
export PATH="$PGBIN:$PATH"
initdb -D "$dir" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
pg_ctl -D "$dir" -o "-k $dir -c listen_addresses=''" -l "$dir/log" start >/dev/null
db() { command psql -h "$dir" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q "$@"; }
echo "PostgreSQL: $(db -tAc 'show server_version')"
db -f "$here/00_supabase_shim.sql"
for m in "$here"/../migrations/*.sql; do db -f "$m"; echo "applied  $(basename "$m")"; done
for s in "$here"/../seed/001_*.sql; do db -f "$s" >/dev/null; echo "seeded   $(basename "$s")"; done
db -f "$here/01_test_helpers.sql"
db -f "$here/../seed/002_link_staff_accounts.sql" >/dev/null; echo "linked   staff accounts (seed 002)"
# idempotency: running the seeds again must not fail or duplicate
for s in "$here"/../seed/*.sql; do db -f "$s" >/dev/null; done; echo "re-ran   seeds (idempotent)"
pass=0
for t in "$here"/[1-9][0-9]_*.sql; do
  echo "— $(basename "$t")"
  out="$(db -f "$t" 2>&1)" || { echo "$out" | sed -n 's/^psql:[^ ]* //p; /FAIL/p' | tail -5; echo "FAILED in $(basename "$t")"; exit 1; }
  echo "$out" | sed -n 's/^psql:[^ ]* NOTICE:  /  /p; s/^NOTICE:  /  /p'
  pass=$((pass + $(echo "$out" | grep -c 'ok - ' || true)))
done
if [ -x "$here/concurrency.sh" ]; then
  echo "— concurrency.sh"; PGHOST="$dir" bash "$here/concurrency.sh"; pass=$((pass + 1))
fi
echo "ALL PASSED: $pass checks"

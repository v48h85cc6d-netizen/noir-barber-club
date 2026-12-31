#!/usr/bin/env bash
# LOCAL MOCK TEST of the website in Supabase mode (see README.md in this folder):
# starts the throwaway stack, builds the site against it, serves it and runs live.e2e.cjs.
# Usage: npm run test:e2e:live      (optional: POSTGREST_BIN=/path/to/postgrest)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
work="$(mktemp -d)"
out="$(mktemp -d)"
cleanup() {
  [ -n "${preview:-}" ] && kill "$preview" 2>/dev/null || true
  bash "$here/stack.sh" stop "$work" >/dev/null 2>&1 || true
  rm -rf "$out"
}
trap cleanup EXIT
bash "$here/stack.sh" start "$work" >/dev/null
set -a; . "$work/env"; set +a
cd "$repo"
node "$here/contract.check.cjs"
# the build gets ONLY the two public values, exactly like a Netlify build would
VITE_SUPABASE_URL="$VITE_SUPABASE_URL" VITE_SUPABASE_ANON_KEY="$VITE_SUPABASE_ANON_KEY" npx vite build --outDir "$out" --emptyOutDir --logLevel error
# (the vite binary itself, so the cleanup stops the server and not just a wrapper)
"$repo/node_modules/.bin/vite" preview --outDir "$out" --port 4199 --strictPort >"$work/preview.log" 2>&1 &
preview=$!
for i in $(seq 1 50); do curl -fs http://localhost:4199/ >/dev/null 2>&1 && break; sleep 0.2; done
curl -fs http://localhost:4199/ >/dev/null || { echo "the preview server did not start (is port 4199 in use?)"; cat "$work/preview.log"; exit 1; }
BASE=http://localhost:4199 node "$here/live.e2e.cjs"

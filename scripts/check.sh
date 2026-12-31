#!/usr/bin/env bash
# Runs every automated check of the project against the LOCAL Supabase stack (Docker). Nothing here touches a
# hosted project. Usage: scripts/check.sh [--no-e2e]
# Steps: SQL lint, local stack up, db reset, pgTAP, the Edge Function. The app/ steps are added automatically once app/ exists.
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
SUPA="npx --yes supabase@2.122.0"
RUN_E2E=1
[[ "${1:-}" == "--no-e2e" ]] && RUN_E2E=0
declare -a NAMES RESULTS

step() { # step <name> <command...>
  local name="$1"; shift
  echo; echo "=== $name"
  if "$@"; then NAMES+=("$name"); RESULTS+=("PASS"); else NAMES+=("$name"); RESULTS+=("FAIL"); fi
}

stack_up() {
  # db, auth, rest, kong are enough; the rest is excluded to save pulls. Playwright runs the Edge Function by itself.
  if $SUPA status >/dev/null 2>&1; then echo "local stack already running"; return 0; fi
  $SUPA start -x realtime,storage-api,imgproxy,edge-runtime,logflare,vector,studio,mailpit,postgres-meta,supavisor
}

# The app needs the local stack's address and publishable key. They come from the CLI, so a fresh clone works
# without app/.env.local. Neither value is printed.
app_env() {
  local out
  out="$($SUPA status -o env 2>/dev/null)" || return 1
  : "${VITE_SUPABASE_URL:=$(sed -n 's/^API_URL="\(.*\)"$/\1/p' <<<"$out")}"
  : "${VITE_SUPABASE_PUBLISHABLE_KEY:=$(sed -n 's/^PUBLISHABLE_KEY="\(.*\)"$/\1/p' <<<"$out")}"
  export VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY
  [[ -n "$VITE_SUPABASE_URL" && -n "$VITE_SUPABASE_PUBLISHABLE_KEY" ]]
}

in_app() { (cd "$ROOT/app" && "$@"); }

# Builds the function as a deployment does. Its libraries stay in the volume `supabase functions serve` reads them from;
# they are fetched here, because only here can the runtime be given the certificates of a machine behind a proxy.
build_function() {
  docker run --rm --entrypoint edge-runtime -v supabase_edge_runtime_grants:/root/.cache/deno \
    -v "${SSL_CERT_FILE:-/etc/ssl/certs/ca-certificates.crt}:/etc/ssl/certs/ca-certificates.crt:ro" -e DENO_TLS_CA_STORE=system \
    -v "$ROOT/supabase/functions:/functions:ro" -w /tmp public.ecr.aws/supabase/edge-runtime:v1.77.8 \
    bundle --entrypoint /functions/start/index.ts --output /tmp/start.eszip
}

# Some machines already ship a Chromium; point Playwright at it rather than downloading a second one.
if [[ -z "${PLAYWRIGHT_CHROMIUM_PATH:-}" && -x /opt/pw-browsers/chromium ]]; then
  export PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium
fi

step "SQL lint: UPDATE/DELETE without WHERE (pg_safeupdate)" python3 scripts/lint_sql_where.py supabase/migrations
step "Local Supabase stack running" stack_up
step "supabase db reset (all migrations + synthetic seed)" $SUPA db reset
# pgTAP counts assume the seed only, so it must run right after the reset above (never after e2e on the same database).
if compgen -G 'supabase/tests/*.sql' >/dev/null; then
  step "pgTAP: supabase test db" $SUPA test db
else
  echo; echo "=== pgTAP: skipped (no supabase/tests/*.sql yet)"
fi

step "Edge Function: start" build_function

if [[ -d app ]]; then
  step "app: address and key of the local stack" app_env
  [[ -d app/node_modules ]] || step "app: npm ci" in_app npm ci
  step "app: typecheck" in_app npm run typecheck
  step "app: lint" in_app npm run lint
  step "app: unit tests (vitest)" in_app npm test
  step "app: build" in_app npm run build
  if [[ $RUN_E2E == 1 ]]; then
    step "app: e2e (Playwright, local stack)" in_app npx playwright test
  fi
else
  echo; echo "=== app/: skipped (not created yet)"
fi

echo; echo "================ SUMMARY"
fail=0
for i in "${!NAMES[@]}"; do printf '%-6s %s\n' "${RESULTS[$i]}" "${NAMES[$i]}"; [[ "${RESULTS[$i]}" == FAIL ]] && fail=1; done
exit $fail

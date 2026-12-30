#!/usr/bin/env bash
# Loads the dashboard's JSON exports into a database. Local stack by default.
# Usage: scripts/import/run.sh [--force] <dir with the four JSON files> [database url]
#
# A load that would drop a programme, or change more than 20% of the deadlines or scores, stops and writes nothing.
# --force lets it through, and is for the owner to decide.
set -euo pipefail
cd "$(dirname "$0")/../.."
FORCE=false
if [ "${1:-}" = "--force" ]; then FORCE=true; shift; fi
SRC="${1:?give the directory holding kih.json, kih-zasoby.json, senior.json, senior-zasoby.json}"
DB="${2:-postgresql://postgres:postgres@127.0.0.1:54332/postgres}"
CSV="$(mktemp -t grants-stage-XXXXXX.csv)"
trap 'rm -f "$CSV"' EXIT

python3 -I scripts/import/stage_csv.py "$SRC" "$CSV"

{
  echo "create temp table stage (project_code text, src text, row jsonb);"
  printf '\\copy stage from %s with (format csv)\n' "'$CSV'"
  cat scripts/import/load.sql
} | psql "$DB" -v ON_ERROR_STOP=1 -v force="$FORCE" --quiet

#!/usr/bin/env bash
# Applies every Supabase migration, in order, to an empty PostgreSQL + PostGIS database
# and runs a few checks on the result. Used by CI and for local testing.
#
# Usage: DATABASE_URL=postgres://postgres:postgres@localhost:5432/letsgo_test scripts/test-migrations.sh
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to an empty test database}"
root="$(cd "$(dirname "$0")/.." && pwd)"
psql_run() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q "$@"; }

echo "Loading Supabase stand-ins"
psql_run -f "$root/supabase/tests/supabase-stubs.sql"

for file in "$root"/supabase/migrations/*.sql; do
  echo "Applying $(basename "$file")"
  psql_run --single-transaction -o /dev/null -f "$file"
done

echo "Checking the result"
psql_run -f "$root/supabase/tests/checks.sql"
echo "Migrations OK"

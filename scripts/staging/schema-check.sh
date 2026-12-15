#!/usr/bin/env bash
# Read-only catalog inspection. Credentials stay in libpq environment, not argv.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/staging/guard.sh
: "${PGPASSWORD:?Provide the staging database password via a local secret manager/environment}"
command -v psql >/dev/null || { echo 'psql is required.' >&2; exit 1; }
# Prevent other inherited libpq options (PGHOSTADDR, PGSERVICE, PGOPTIONS, etc.)
# from overriding the independently checked, exact project host.
env -i PATH="$PATH" HOME="$HOME" PGPASSWORD="$PGPASSWORD" \
  PGHOST="db.${FANGER_STAGING_REF}.supabase.co" PGPORT=5432 PGUSER=postgres PGDATABASE=postgres PGSSLMODE=verify-full \
  psql -X --no-psqlrc --set=ON_ERROR_STOP=1 --file=scripts/staging/schema-check.sql

#!/usr/bin/env bash
# Authenticated read-only connection check, exact direct project host only.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/staging/guard.sh
: "${PGPASSWORD:?Provide the staging database password via a local secret manager/environment}"
command -v psql >/dev/null || { echo 'psql is required.' >&2; exit 1; }
env -i PATH="$PATH" HOME="$HOME" PGPASSWORD="$PGPASSWORD" \
 PGHOST="db.${FANGER_STAGING_REF}.supabase.co" PGPORT=5432 PGUSER=postgres PGDATABASE=postgres PGSSLMODE=verify-full PGCONNECT_TIMEOUT=10 \
 psql -X --no-psqlrc --set=ON_ERROR_STOP=1 --tuples-only --no-align --command='select current_database(), current_user, version();'

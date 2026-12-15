#!/usr/bin/env bash
# Operator-invoked only. Default is a dry-run. Never run by automated startup.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/staging/guard.sh
command -v supabase >/dev/null || { echo 'Install the Supabase CLI before running this script.' >&2; exit 1; }
[[ -f supabase/config.toml ]] || { echo 'Initialize and review a local Supabase CLI config first.' >&2; exit 1; }
[[ -f supabase/.temp/project-ref ]] || { echo 'Link the reviewed staging project using the Supabase CLI first.' >&2; exit 1; }
linked=$(tr -d '\r\n' < supabase/.temp/project-ref)
[[ "$linked" == "$FANGER_STAGING_REF" && "$linked" != 'ikpgzbvrjgwztzokwzui' ]] || { echo 'Linked project does not match the approved staging reference.' >&2; exit 1; }
# Log only action and status, not CLI output, connection strings or credentials.
log_event() { printf '%s action=%s status=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" >> "${FANGER_STAGING_LOG:-/tmp/fanger-staging-operations.log}"; }
run_logged() { local action="$1"; shift; local status=0; "$@" || status=$?; log_event "$action" "$status"; return "$status"; }
umask 077
case "${1:---dry-run}" in
  --status) run_logged migration-list supabase migration list --linked ;;
  --dry-run) run_logged migration-dry-run supabase db push --linked --dry-run ;;
  --apply-reviewed)
    # Fail closed if a required RPC is missing or a migration is marked UNVERIFIED.
    # Static checks are not a substitute for independent review or staging tests.
    node scripts/staging/migration-static-check.mjs --require-ready >/dev/null || { echo 'Static migration readiness gate failed; inspect migration-static-check.mjs output.' >&2; exit 1; }
    [[ "${FANGER_MIGRATIONS_REVIEWED:-}" == 'YES' ]] || { echo 'Independent review and FANGER_MIGRATIONS_REVIEWED=YES required.' >&2; exit 1; }
    [[ -t 0 ]] || { echo 'Interactive confirmation required.' >&2; exit 1; }
    printf 'Apply reviewed repository migrations to the linked STAGING project? Type the staging ref: '
    read -r confirm
    [[ "$confirm" == "$FANGER_STAGING_REF" ]] || { echo 'Confirmation did not match.' >&2; exit 1; }
    run_logged migration-apply supabase db push --linked ;;
  *) echo 'Usage: migrate.sh [--status|--dry-run|--apply-reviewed]' >&2; exit 2;;
esac

#!/usr/bin/env bash
# Source this file. It rejects missing, malformed and known-production references.
set -euo pipefail
: "${FANGER_STAGING_REF:?Set FANGER_STAGING_REF to the approved staging project ref}"
[[ "$FANGER_STAGING_REF" =~ ^[a-z]{20}$ ]] || { echo 'Invalid staging project reference.' >&2; exit 1; }
[[ "$FANGER_STAGING_REF" == 'osbybpdzrvgzxzfvubad' ]] || { echo 'Refusing project: only the approved FANGER staging reference is allowed.' >&2; exit 1; }
[[ "${FANGER_STAGING_ACK:-}" == 'ISOLATED_STAGING_ONLY' ]] || { echo 'Set FANGER_STAGING_ACK=ISOLATED_STAGING_ONLY after verifying the project.' >&2; exit 1; }

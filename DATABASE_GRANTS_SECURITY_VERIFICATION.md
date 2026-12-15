# FANGER — isolated database-grants verification

> **Update:** The guarded grant draft was later revised to prohibit all direct message INSERT and depend on a reviewed secure-send RPC. The 16 historical checks below covered the previous version, not that revision. The revised draft remains untested and unapplied.

## Result

**16 checks passed, 0 failed** in a disposable, in-memory PGlite database using fictional users and simulated Auth roles. No connected database was accessed or modified in this work item; no migration was applied to Supabase or deployed. This is meaningful PostgreSQL-compatible local behavior, **not a Supabase staging or production security certification**.

Prior connected metadata indicated that `anon` and `authenticated` had broad public-table grants including `TRUNCATE`. RLS does not govern `TRUNCATE`. Those metadata results were not refreshed in this work item; SQL-interface reachability and exploitation were not tested or demonstrated.

## Work done

- Strengthened `supabase/drafts/20261212120000_grants_and_message_metadata.DRAFT.sql`, a **guarded, non-executable draft**, not an approved migration. It explicitly revokes client/PUBLIC INSERT grants on `chat_messages.id`, `created_at`, and `expires_at`; grants only intended message input columns; and adds fail-closed checks for effective TRUNCATE, REFERENCES and TRIGGER on the named eight tables, anonymous table-level row privileges, and message server-controlled INSERT columns. The checks abort the transaction if these tested effective permissions remain.
- The draft does **not** silently revoke shared inherited-role permissions. If the tested inheritance paths remain, it aborts so an operator can investigate. Other inherited grants, explicit grants on other columns, SET ROLE paths, default privileges, schemas, function privileges/ownership and other interfaces still need comprehensive review.
- Extended `tests/integration/disposable-schema.mjs` to test explicit column grants and simulated role inheritance. The draft guard was removed **only from a temporary string in the disposable process**; the source guard remains present. Local migration files were applied in order **only inside the in-memory test database**.
- Updated `supabase/drafts/SECURITY_MIGRATION_REVIEW.md` with the limited test results and remaining gates.

## Test coverage

The harness simulates four fake identities and locally applies the five source migrations. It tests: participant room reads and outsider isolation; profile self-read; forged sender and cross-room reply denial; reaction authorization and add/change/remove; report authorization and reporter/reported association; the simulated baseline TRUNCATE grant; draft revocation; denial of forged timestamps and normal message insert; TRUNCATE/REFERENCES/TRIGGER on all eight named tables for both client roles; removal of explicit message-column grants; and abort on simulated inherited TRUNCATE or timestamp INSERT. Final result: **16 pass / 0 fail**.

The harness simulates the `auth.uid()`/`auth.jwt()` interface and broad grants. It does not reproduce exact connected role memberships and policies, production `PUBLIC` or per-column privileges, Supabase Auth, PostgREST, actual Realtime authorization, service-role access, connection pooling, transaction races, browser behavior or legitimate rollout order. Some negative tests assert that an operation is rejected but do not establish the exact layer or error code responsible. A passing local test does not mean the feature works in the connected project.

## Reproduce locally

Use a clean isolated workspace; never pass credentials or point at an external DB. The harness does not accept database URLs. Install the test dependency separately, then run:

```sh
npm install --prefix /tmp/fanger-pglite --no-save --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.3
UV_THREADPOOL_SIZE=1 PGLITE_ROOT=/tmp/fanger-pglite/node_modules/@electric-sql/pglite \
  node --max-old-space-size=384 --wasm-num-compilation-tasks=1 tests/integration/disposable-schema.mjs
```

The test package and `/tmp` directory are disposable and not part of the application dependency lock. The concurrency/resource flags helped this environment complete the previously stalled PGlite initialization.

## Required next steps before any application

1. Review exact connected schema drift, all direct and inherited privileges, all table/column and function ACLs, role ownership and SET ROLE paths, and default privileges using safe metadata-only queries. Review the local draft's interaction-migration dependencies and service-role/owner paths.
2. Establish a separate disposable Supabase staging environment with fake identities, no production data and approved cost controls. Apply reviewed migrations there, verify real Auth, PostgREST, RLS, realtime and the user journeys, including multi-session/race tests and rollback.
3. Independent security review and explicit approval are required before converting the guarded draft into a versioned executable migration or making connected changes. Prepare an exact prior-ACL/definition snapshot and a reviewed staged rollback; never restore broad grants blindly.

No overall percentage or public-launch-readiness conclusion is implied by these isolated tests.

# Staging backup, rollback and owner actions

## Gate and actual state

Target `fanger-staging`, ref `osbybpdzrvgzxzfvubad`, is a separate identified Supabase project. Current read-only connector SQL reaches PostgreSQL 17.12 as postgres; current migration ledger and public application tables are empty. Empty public schema does **not** mean the Auth, Storage, platform config or user data are empty, disposable or safe to destroy. No backup, restore, migration, staging test account or database write was performed in this task. Production was not connected or modified. User approval for staging writes is conditional on **independent review, backup verification and rollback checks all passing**. Do not remove the `UNVERIFIED` gate or use the connector's write functionality to bypass it.

## Backup mechanism and current unknowns

The connected Supabase connector exposes project metadata, read-only/general SQL and migration actions but **no backup-list, restore, or backup-configuration tool**. `get_project` does not report the project plan, backup/PITR status, existing recovery points or restore entitlement. Therefore **automated backups enabled: unknown; manual backup required: unknown; restoration availability: unknown; restore successfully tested: no.** The dashboard or a suitably scoped, separately configured Supabase Management API/CLI is necessary to inspect actual backup state. Do not assume that a paid plan is enabled merely because Supabase supports backups.

Supabase documents daily backups for Pro/Team/Enterprise and recommends off-site logical exports for Free; availability/retention depend on the actual plan. Physical/PITR backups cannot be treated as downloadable logical dumps. Database backups exclude object bytes in Storage, and Auth settings/API keys, Realtime settings and Edge Functions require separate inventory. Dashboard restore can make a project unavailable and may overwrite data. See [Supabase database backups](https://supabase.com/docs/guides/platform/backups) and [CLI backup reference](https://supabase.com/docs/reference/cli/supabase-backups-restore).

`pg_dump` and `pg_restore` are present locally; Supabase CLI, Docker and a local PostgreSQL server are absent. Existing connector read access is enough for catalog evidence but **not** to directly stream a pg_dump. An operator-run, securely managed staging-specific PostgreSQL connection is required if using a logical export; never put passwords or URLs containing credentials in chat, a shell command argument, logs or repository. A logical public-schema-only export is **not** a full platform backup; it may omit Auth, Storage objects, roles, extensions, secrets and service configuration. A clean migration replay is **not** proof that a user's data is recoverable.

## Owner/independent operator: precise backup gate

1. Open Supabase dashboard → project **fanger-staging**, verify ref `osbybpdzrvgzxzfvubad` in Project Settings. Open **Database → Backups** and record plan, backup/PITR availability, recovery point timestamps, whether a new point is available, and whether a separate restore target can be used. Do not share credentials or backup contents. Do not restore over staging or production.
2. Arrange an independently reviewed recovery plan. If platform backups are available, use an approved *separate disposable restore target*, accounting for potential cost and automatic external jobs; request specific approval before creating that target. If not, arrange a securely stored, encrypted, staging-only logical export and an approved isolated destination, with explicit scope for schema, data, roles/ACLs, Auth configuration and Storage bytes. The default Supabase CLI dump excludes managed schemas and may omit data/roles: the reviewer must select and validate a suitable method, not assume a dump is complete.
3. Perform a restore rehearsal **only to the separately approved isolated destination**. Record operator, source/target refs (not credentials), timestamps, backup type, encryption/access control, integrity/hash, restore result and any skipped objects. Compare expected schema/migration ledger, function definitions, effective grants/RLS, relevant row counts without exposing rows, Auth/Realtime settings and required Storage objects. Test recovery time. Confirm no external triggers/jobs run unexpectedly.
4. Independent reviewer signs off the exact migration hashes, security findings and dependencies; separately sign off rollback/fix-forward steps and the verified restore evidence. The operator confirms the staging gate conditions and actual approved file hashes. The assistant then checks the linked project and executes only an explicitly reviewed staging operation. The user has already provided conditional staging approval; this document does not request it again.
5. Rollback is not 'drop everything': the existing frontend expects secure send; restoring old message insert grants can reopen forged IDs/timestamps; deleting the idempotency index/column can lose retry evidence; the migration chain contains cascades, deletes, policy changes and owner/report data. Prefer stop traffic/fix forward when rollback would weaken security. Any overwrite or restore needs separate approval and target verification.

## A. Things the agent can do immediately

- Package six migrations, guarded drafts, review checklist, hashes, test descriptions and rollback risks. See `FANGER_INDEPENDENT_SECURITY_REVIEW.zip` and `security-review/README.md`.
- Make read-only connector catalog/ledger/health checks against staging; no password is needed for those checks. Prepare local tests, static checks and application fixes without changing any connected database.
- Diagnose browser runtime and improve local test fixtures. One isolated Chromium privacy/offline fixture passed; its repeat failed to start Chromium within 10 seconds with D-Bus errors, so reliability is unresolved.
- Prepare exact staging assertions, actual PostgreSQL concurrency tests and operator procedures; do not claim they passed before running them.

## B. After access/gate completion — exact requirements

1. **Actual staging Auth/two-browser:** owner configures `VITE_SUPABASE_URL=https://osbybpdzrvgzxzfvubad.supabase.co` and a staging **publishable/anon** key in a protected execution environment (Supabase dashboard → staging → Connect / API Keys). Confirm anonymous sign-in configuration in Authentication. No service-role key in VITE variables. Agent verifies host/role via guarded test; only after review and recovery gates executes approved disposable-user tests.
2. **Optional direct psql/CLI backup/restore verification:** owner/operator securely configures staging-only database password or connection via a secret manager for an approved method. Direct access is not required for connector catalog queries. The agent must verify exact host, TLS and role and only use a read-only connection when approved; dump artifacts can contain sensitive data and belong in encrypted off-workspace storage, not chat.
3. **Reviewed staging migration:** owner/independent operator provides completed signed review of exact hashes plus passing backup/restore/rollback evidence. Existing conditional approval then applies, subject to verifying identity, script safety and write permissions. Independent reviewer findings may require code revision and a new review. Execute no production change.
4. **Owner API staging:** if owner dashboard testing is selected, configure staging-only server secrets in server secret manager, never chat/client: `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_SESSION_ENCRYPTION_KEY` plus correct server URL/public key/origin. Do not provision or change real owner roles without scope and approval.

## C. Owner / independent third party only

- Appoint an independent PostgreSQL/Supabase security engineer for `FANGER_INDEPENDENT_SECURITY_REVIEW.zip`; they sign off exact migration hashes and findings. No separate independent qualified agent is available here.
- Check backup dashboard and engage a recovery operator; approve any separately provisioned restore target, cost and restore procedure. Provide non-secret evidence of a successful isolated rehearsal and rollback check.
- Identify the FANGER Vercel project/team and source-control repository, or later approve their creation; choose domain/DNS when ready. No public deployment, production changes or spending is implied by staging approval.
- Provide a browser-enabled runner/physical device if diagnosed automation instability persists; arrange privacy/legal and security review, moderation staffing and explicit approved load-test budget before public launch.

## Remaining critical blockers

Independent review, verified backup/restore and rollback (all pending); no staged FANGER schema or secure RPC; actual Auth, RLS, effective privileges including TRUNCATE, Realtime and two-browser messaging not tested; atomic matchmaking and consent recovery incomplete; browser runner flaky; owner dashboard real authentication not verified. Local tests and a single browser fixture pass do not establish production readiness.

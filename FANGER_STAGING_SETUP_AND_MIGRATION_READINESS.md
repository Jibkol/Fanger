# FANGER — isolated Supabase staging setup and migration readiness

> Update: a sixth versioned secure-send candidate now exists and is explicitly UNVERIFIED and unapplied. Earlier references below to its absence describe the former five-migration baseline. The static apply gate remains blocked; see `FANGER_STAGING_MIGRATION_PLAN.md` §7 for current status.

**Status: prepared, not provisioned, not operational, and not approved for production.** This guide and the accompanying scripts are preparation only. No staging project, branch, accounts or credentials were created; no migration was deployed or applied; production was not modified. The most recent connected metadata audit recorded two applied migrations; do not use these instructions to reconcile production.

## 1. Required staging environment

Use a **separate Supabase project** dedicated to staging, not the connected FANGER production project. It must support PostgreSQL, Auth with anonymous sign-ins enabled for staging, PostgREST, Realtime/Postgres Changes, the `anon`, `authenticated`, and `service_role` roles, RLS, functions, the `supabase_realtime` publication, and a reviewed migration history. Confirm project ownership, region, quotas, cost limits and plan before provisioning. Do not copy production users, tokens or conversations. A local Supabase stack with Docker-compatible runtime and Supabase CLI is another option but requires both tools and adequate local resources; this workspace currently has neither Docker/Podman nor the Supabase CLI or PostgreSQL server. `psql` client exists. Local PGlite alone does not provide real Auth, Realtime, PostgREST or browser-session behavior.

For testing: Node/npm and locked dependencies, Playwright with installed Chromium, independent browser contexts, network access to the isolated staging project, and non-production test identities created by Auth. Auth configuration and provider rate/captcha settings must be reviewed in staging. A custom domain or pooler configuration requires separate review; the prepared scripts intentionally accept only standard direct project hosts. No owner/staff credentials or sensitive values should be sent in chat.

## 2. Ordered local migration inventory

| Order / file | Tables, relationships, functions, policies and grants | Dependencies and risks |
|---|---|---|
| `20261210162026_initial_fanger_schema.sql` | Creates `profiles` → `auth.users`; `chat_sessions` → two `auth.users`; `chat_messages` → session/sender; `safety_reports` → reporter/session; `owner_roles` → user; `owner_audit_log` → optional actor. Creates indexes, enables RLS. Policies: profile self CRUD, sessions participant SELECT, messages participant SELECT / self INSERT to active room, report self INSERT, owner-role self SELECT, owner audit owner SELECT. Creates `purge_expired_fanger_data()` security definer with empty search_path; revokes PUBLIC/anon/authenticated EXECUTE. | Requires Supabase Auth schema, roles and pgcrypto. Server-generated timestamps are defaults, not enforced against client-supplied inserts. Purge is not scheduled or verified. Original report insert permits null session. |
| `20261210162356_matchmaking_and_realtime.sql` | Creates `match_queue` → auth user with queue index, RLS and no direct client policies. Creates security-definer `start_fanger_match()` and `end_fanger_match(uuid)`, empty search_path; revokes PUBLIC/anon execution and grants authenticated. Adds `chat_messages` to `supabase_realtime`. | Depends on initial tables, roles and publication. Publication addition is unconditional and may conflict on replay. No proven cross-column one-active-room invariant or safety exclusion; queue locks and concurrent races require real concurrent tests. |
| `20261210170000_chat_match_client_rpcs.sql` | Creates security-definer `get_fanger_match_partner(uuid)` and `leave_fanger_match_queue()`; empty search_path; revoke PUBLIC/anon and grant authenticated. No new table/policy. | Depends on initial schema and queue. Required by current frontend and absent from previous connected metadata. Participant-only lookup must be tested. |
| `20261210180000_owner_club_goat_aggregate.sql` | Creates security-definer `get_owner_club_goat_counts()` grouped by `profiles.primary_club × goat_choice`, suppressing cells under 5; revoke PUBLIC/anon/authenticated, grant service_role. No new table/policy. | Depends on profiles/GOAT column and service role. Must verify aggregate-only use and inference/privacy controls; service-role bypass requires server security. |
| `20261211120000_chat_interactions.sql` | Adds `chat_messages.reply_to_message_id` self-FK/index and invoker trigger `fanger_validate_reply`; creates `chat_message_reactions` → message/user/session, PK `(message_id,user_id)`, emoji check, RLS/participant SELECT; revokes direct INSERT/UPDATE/DELETE. Creates security-definer `set_fanger_reaction` and `submit_fanger_report`, restricted to authenticated; adds `safety_reports.reported_user_id`, drops old report INSERT policy, adds AAL2 owner/moderator report SELECT, adds reactions to publication. | Depends on initial/queue and Realtime publication. Policy creation is not uniformly idempotent; review existing policies before replay. `ON DELETE SET NULL` can lose deleted-reply indicator; may also affect idempotent payload comparison. Report RPC ends room but does not by itself guarantee safety exclusions, rate limits, moderation or recovery rules. |

**Additional guarded, non-executable drafts—not deployable migrations:**

- `supabase/drafts/20261211100000_chat_continuity_reliability.DRAFT.sql`: exploratory/unsafe continuity design, not a verified implementation. Do not apply.
- `supabase/drafts/20261212120000_grants_and_message_metadata.DRAFT.sql`: RPC-only least-privilege proposal; guarded by unconditional exception. The earlier PGlite checks covered its previous direct-insert version, not the current revised draft. It now requires the separately reviewed secure-send implementation and revokes direct message INSERT. Neither draft is approved or staging-tested; review dependency order and security policy before promotion.
- `supabase/drafts/20261212150000_idempotent_live_messages.DRAFT.sql`: guarded send RPC/client-key draft; no executable migration or real staging verification. It revokes direct message INSERT; both drafts now intend to revoke direct INSERT. The grant draft references client_message_id, so it depends on the reviewed secure-send schema being present first. The final design must be converted into one reviewed versioned migration chain with the correct order and verified effective privileges after all migrations.

**Missing/incomplete relative to app:** the local client expects `send_fanger_message` but it exists only in the guarded draft, not the five migrations or previous connected function inventory. Partner lookup, queue leave, reaction/report and aggregate exist locally but were absent in the earlier connected metadata. Live typing, race-safe unique active-room constraints, block/matching safety exclusions, two-minute interruption handling, 30-minute accepted recovery, durable outbox and verified scheduled deletion do not have approved complete migrations. Do not claim these are implemented based on file names.

## 3. SECURITY DEFINER/function review and role design

All reviewed functions set empty `search_path` and use qualified application relations. This is a source observation, not a security certification. Verify actual owners, effective execute privileges, role inheritance/SET ROLE, default privileges, RLS bypass and all call chains in staging.

| Function | Intended caller and key review |
|---|---|
| `start_fanger_match()` | Authenticated caller via `auth.uid()`, must have profile; transaction/eligibility and uniqueness still inadequate for release; rate limiting unverified. |
| `end_fanger_match(uuid)` | Authenticated participant only; no reason/idempotent lifecycle semantics; test outsider/repeated/concurrent actions. |
| `get_fanger_match_partner(uuid)` | Authenticated participant in active unexpired room; returns partner nickname/club only; verify leakage and lifecycle. |
| `leave_fanger_match_queue()` | Authenticated identity can delete only its own queue row; cancel vs concurrent match race unverified. |
| `purge_expired_fanger_data()` | No PUBLIC/anon/authenticated execute. Source comment expects privileged scheduler but actual connected service-role grants and scheduled execution need verification. Destructive; never test on production. |
| `get_owner_club_goat_counts()` | service_role only; server owner auth/AAL2 and suppression checks mandatory. No direct profile rows/chat in aggregate. |
| `set_fanger_reaction(uuid,uuid,text)` | Authenticated active-room member; message/session validation and fixed emoji list; test duplicate/realtime/delete paths. |
| `submit_fanger_report(uuid,text,text)` | Authenticated participant, report category validation and server-selected other participant; no full moderation or no-rematch guarantee. |
| `send_fanger_message(uuid,uuid,text,uuid)` | Guarded draft only; authenticated room member, payload/idempotency validation, server timestamps. Review races, deletion of reply targets, idempotency across rooms and transaction rollback. |
| `fanger_validate_reply()` | Trigger function is not SECURITY DEFINER in source. Review execution/trigger context and same-room validation under actual RLS. |

**Proposed least privilege, subject to independent review, not an applied policy:** `anon` no direct application-table access or privileged RPCs; Supabase anonymous *signed-in* users operate as `authenticated`. `authenticated` self-profile CRUD constrained by RLS; participant-only SELECT on sessions/messages/reactions; no direct queue, report, session, reaction or message writes when reviewed RPC-only design is adopted; execute only necessary participant-validated RPCs. `service_role` is server-only and bypasses RLS; tightly limit exposure, endpoint capabilities, IAM and logging. PostgreSQL RLS does not protect TRUNCATE; do not grant TRUNCATE, REFERENCES or TRIGGER to client roles without an explicit need. Verify inherited and column-level privileges and actual SQL reachability. Review storage separately; no user upload functionality is currently required. No service key, DB password, JWT secret or internal token belongs in browser code.

## 4. Environment variables and secret handling

| Variable | Use | Visibility |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser Supabase endpoint; staging test enforces exact staging project URL | Public, bundled. Staging URL only. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser Supabase publishable/anon key | Public by design, bundled; never use a secret/service key. |
| `SUPABASE_URL` | Owner API provider endpoint | Server config; staging endpoint. |
| `SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_ANON_KEY` | Owner Auth provider key; publishable alias | Public-class key, configured server-side for API. |
| `SUPABASE_SERVICE_ROLE_KEY` | Owner server aggregate/admin API | **Server-only secret**, RLS bypass; not needed for the two-fan test. |
| `OWNER_SESSION_ENCRYPTION_KEY` | Owner cookie encryption; 32 bytes as 64 hex chars | **Server-only secret**, unique for staging, generated and stored through approved secret manager. |
| `PUBLIC_APP_ORIGIN` | Exact owner mutation origin | Server config, not secret; required/recommended to be exact staging origin. |
| `FANGER_STAGING_REF` | Project guard for scripts | Nonsecret; must be distinct from production; validate independently in Supabase dashboard. |
| `FANGER_STAGING_ACK` | Explicit `ISOLATED_STAGING_ONLY` safety acknowledgment | Nonsecret. |
| `FANGER_MIGRATIONS_REVIEWED` | `YES` required before interactive apply script | Nonsecret; not a substitute for independent review. |
| `FANGER_STAGING_AUTH_WRITES`, `FANGER_STAGING_BROWSER_WRITES` | Separate `YES` acknowledgments for tests that create staging Auth users/data | Nonsecret. |
| `PGPASSWORD` | `schema-check.sh` direct staging DB connection | **Secret**, supply through a local secret manager or secure prompt, not a command-line argument, file committed to Git or chat. Script passes it only through environment to psql; environment access remains sensitive. |
| `SUPABASE_ACCESS_TOKEN` | Optional CLI authentication for staging link/push | **Secret**; use approved CLI auth/secret manager. Do not print, commit or send in chat. |
| `PGLITE_ROOT` | Optional disposable test dependency path | Local path, not a staging service or credential. |
| `NODE_ENV`, `CI` | Build/test behavior | Nonsecret. |

Existing `.env` / `.env.*` patterns are in `.gitignore` except `.env.example`, but no Git history is available to inspect. Keep separate staging/production values, restrict access, rotate on exposure and use CI secret storage. Never put a privileged value behind a `VITE_` name. Avoid shell tracing (`set -x`), command history containing values, logs, screenshots, traces or artifacts containing credentials. Supabase CLI may prompt locally; never provide secrets in chat.

## 5. Prepared staging scripts — do not run until staging is explicitly configured and reviewed

Files are local only:

- `scripts/staging/guard.sh`: requires a 20-character staging ref, explicit staging acknowledgment, and denies the known FANGER production ref.
- `scripts/staging/connectivity.sh`, `schema-check.sh` + `schema-check.sql`: read-only system-catalog inventory of RLS, policies, effective dangerous grants, selected column grants, function owners/execute privileges, direct role memberships and publication. It fixes the host to `db.<staging-ref>.supabase.co`, port 5432, database/user `postgres`, `sslmode=verify-full`, and starts `psql` with a clean environment to block inherited libpq host overrides. It does not query user records or inspect all ACL/default/indirect grants and is not a schema backup. Direct DNS/IPv6 access and trusted CA may be required. Service role/owner grants, migration ledger rows, all views/triggers, column ACLs, transitive memberships, storage details and actual policy behavior need further checks.
- `scripts/staging/migration-static-check.mjs`: offline sequence/RPC/hash inventory. Its `--require-ready` gate currently fails because `send_fanger_message` is missing from the executable migration chain. `FANGER_MIGRATION_STATIC_MANIFEST.json` records the current static output.
- `scripts/staging/assert-schema.sh` + `assert-schema.sql`: staged catalog assertions for specified RLS flags, effective dangerous grants, message column inserts, RPC permissions, required indexes and publication. Not a behavior, concurrency or Realtime test; not run against staging.
- `scripts/staging/migrate.sh`: CLI-linked project ref must exactly match the independently supplied staging ref; rejects known production. Supports `--status`, defaults to `--dry-run`; `--apply-reviewed` additionally requires the offline readiness gate, an explicit review flag and interactive confirmation of the staging ref. It writes only action/time/exit-status metadata to an operator-only log (default `/tmp/fanger-staging-operations.log`), not the CLI output or credentials. It considers only files under `supabase/migrations/`, **not guarded drafts**. Review local/remote migration history and the exact linked project outside the script; do not create an executable successor until security review. CLI defaults/config/version and network endpoints must be checked independently; guardrails are not a substitute for human project verification.
- `scripts/staging/check-auth.mjs`: with a separate explicit write acknowledgment, creates two real anonymous identities in the exact staging project and validates they are distinct; prints no user IDs or tokens. Signing out does not delete the Auth records. Use only throwaway staging and an agreed cleanup/retention plan.
- `tests/staging/playwright.config.mjs` and `two-users.spec.js`: with a separate explicit write acknowledgment and exact staging URL, start a local Vite server and create independent browser contexts, onboard fans, try matching, exchange messages, reload and check a third anonymous user's unrelated-room read. No mocked API. Traces/screenshots/videos disabled to reduce leakage. This is an initial smoke test, **not** the full 17-scenario acceptance suite; current migration drift means it is expected to fail until reviewed staged implementation exists. It creates persistent staging users/profiles/messages and does not perform destructive cleanup. Do not publish test reports containing session values.

### Suggested operator sequence

1. Obtain explicit approval for staging provisioning, budget, retention and test data. Confirm a new staging project ref through the dashboard; **never use the production ref**. Do not use the existing production project or its credentials.
2. On a secure operator workstation, install/review compatible Supabase CLI, Node/npm, Playwright Chromium and `psql`. Review the repository migrations, local changes, CLI options and guard limitations. Make a schema-only staging backup/snapshot where available; no production user data required. Obtain independent security review and a rollback plan for each change.
3. Set nonsecret controls in your shell: `FANGER_STAGING_REF` and `FANGER_STAGING_ACK=ISOLATED_STAGING_ONLY`. Set staging `VITE_SUPABASE_URL` and **publishable** key through your local secret/config workflow. Do not put sensitive values in chat or commands recorded in shell history.
4. Configure/link only the staging ref using the Supabase CLI. Run `scripts/staging/migrate.sh --dry-run`, inspect output and ledger carefully. An approved staging operator may use `--apply-reviewed` only after review, snapshot, explicit confirmation and a correct migration plan. **This report does not authorize that operation.** The current five files alone do not include the send RPC, and guarded drafts must not be silently unguarded.
5. With `PGPASSWORD` supplied securely, run `scripts/staging/schema-check.sh`; inspect catalog results and capture a sanitized review record. This is diagnostic output, not a pass/fail policy engine or proof of real RLS behavior.
6. Once staging writes are separately approved, run `FANGER_STAGING_AUTH_WRITES=YES node scripts/staging/check-auth.mjs`; independently verify retention/cleanup of test users. For browser smoke: `FANGER_STAGING_BROWSER_WRITES=YES npx playwright test --config=tests/staging/playwright.config.mjs`. A failure is a real failed test, not evidence of user data loss; do not mark success until observed. These tests are **not run here**.
7. Expand and run actual owner/RLS, race, timing, reconnection, Skip/Report, reactions, typing, cleanup, mobile/accessibility, restore and cost-capped performance tests using separate staging accounts. Record exact results and obtain independent review before considering production.

## 6. Validation performed for this preparation

- Shell syntax check for all three scripts: **passed**. Node syntax check for auth script, browser config and spec: **passed**.
- Local production-reference guard checks: shell, auth script and browser config each rejected the known production ref; missing shell ref rejected. These are local guard checks with **no network calls**; they cannot prove misconfiguration or all bypasses impossible.
- Existing Node helper/mock suite: **33 passed, 0 failed, 0 skipped**. Not Supabase integration.
- Staging connectivity: **not run**. Staging migrations: **0 applied**. Real anonymous sessions: **0 created**. Real browser messaging, RLS/Re­altime, concurrency and restore checks: **0 run**.
- Security remediation readiness: guarded draft and partial PGlite checks exist; **not reviewed for production or applied**. No production issue has been fixed by this preparation alone.

## 7. Required next decision

Approve or supply an independently isolated staging project and its nonsecret project reference through normal connected-project selection, or provide a container-capable local environment. Do not send passwords, API secrets, authenticator codes or tokens in chat. After staging is configured, verify its identity and connectivity, then proceed with the reviewed test plan. FANGER remains not launch-ready.

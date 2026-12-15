# FANGER chat continuity & reliability audit

**Audit date:** 10 December 2026  
**Scope:** Read-only inspection of the connected Supabase project plus a narrowly scoped local UI correction.  
**Environment:** Source project `/home/user/fanger`; Supabase project ref `ikpgzbvrjgwztzokwzui`. This audit did not apply database migrations, change Supabase/Auth settings, deploy, bill, or run load against the service.

## Executive status

The current chat has a working architectural starting point—anonymous Supabase Auth IDs, a server-side matching RPC, RLS-protected message rows and a Postgres Changes subscription—but it does **not** yet meet the requested continuity/reliability contract. In particular, there is no server-owned interruption state or two-minute recovery protocol, no recovery-only startup RPC, no message idempotency key, no distinct Leave transition, and no tested end-to-end service recovery.

A small local correction removes the misleading 90-second browser recovery timer. A browser `offline` event is not a server-recorded interruption, and a browser countdown must not decide that a chat expired. When the browser comes back online, the existing active session is now re-checked and its server message history is fetched; this is only a best-effort client resync against the current schema, **not** the requested two-minute recovery feature.

No production behavior has been changed. Do not treat this source-only work as deployed or as permission to apply the proposed future schema work.

## Verified current architecture

- The browser persists a Supabase anonymous Auth session; `saveProfileToCloud()` obtains/creates that user and upserts the profile by `auth.users.id`.
- `start_fanger_match()` checks for an active session and otherwise inserts/retains the caller in `match_queue`, selects a candidate using `FOR UPDATE SKIP LOCKED`, creates a session and removes both queue rows. This is not a recovery-only operation: on a caller with no active chat it queues them.
- `match_queue.user_id` is the primary key, which helps avoid duplicate queue rows for one identity. There is no demonstrated cross-column uniqueness guard for simultaneous active sessions; this was not race-tested.
- A successful client send inserts into `chat_messages`; the database supplies message ID/time and the client only displays the send as successful after the insert returns. Realtime publishes inserts; initial history is fetched in timestamp order, limited to 300, and the UI deduplicates by message ID.
- Confirmed Skip calls `end_fanger_match()` and then requests another match. Session status is polled every five seconds. RLS blocks ordinary inserts unless the session is active and the sender is a participant.
- Existing message expiry is 24 hours, but purge is manual; an expiry timestamp is not proof that rows are actually deleted on schedule. Routine owner chat browsing is not part of this audit.

## Local source change

Files changed:

- `src/App.jsx`: removed the local 90-second reconnect timer and its “still offline / recovery expired” client state. Offline now says the chat is paused and not skipped, and Skip remains disabled while offline. On online recovery, the UI checks the current session status and reloads persisted messages where the current server API allows it.
- `tests/chat-composer.spec.js`: changed the offline test to assert there is no client-owned recovery countdown and that offline does not activate Skip.

This is deliberately a small honesty/safety correction. It does **not** guarantee recovery, prevent room expiry, add a server interruption marker, or replace a dedicated server recovery endpoint. The pre-existing 24-hour server session expiry is still unrelated to the desired two-minute recovery window.

## Connected project observations (read-only)

- The migration list reports only `20261210162026 initial_fanger_schema` and `20261210162356 matchmaking_and_realtime`. Local `20261210170000_chat_match_client_rpcs.sql` is not listed remotely.
- Auth configuration reports anonymous users disabled, although the client invokes `signInAnonymously()`. A cloud-auth UI test explicitly models anonymous sign-in being disabled. Do not silently enable it; staging verification and approval are required.
- Supabase health identifies the Realtime service as healthy while its detailed status reports `db_connected=false` and `replication_connected=false`. This inconsistency remains unresolved; live message delivery cannot be claimed from a service-level health label.
- Catalog inspection found the expected profiles, queue, session and message tables, with estimated zero rows; direct counts also returned zero profiles, queue rows and messages. There was no real two-person session to use for a live test.
- Registered public FANGER RPCs found in the live project include `start_fanger_match()` and `end_fanger_match(uuid)` (authenticated execution); no disconnect, recover, heartbeat, message-send RPC or explicit Leave RPC was found. Purge is not executable by ordinary client roles.
- No server scheduler (`pg_cron`) was found in the inspected extensions. A reliable “browser disappeared” interruption timestamp cannot be manufactured from a browser-only offline event; a reviewed server heartbeat/timeout mechanism and its scheduling/operations plan are needed.

## Acceptance test matrix A–J

**None of the requested Supabase-backed reliability scenarios has been run.** Existing browser tests cover local preview/composer behavior, not two authenticated users or database races.

| ID | Required scenario | Status | Why / evidence needed |
|---|---|---|---|
| A | Basic match and persisted message | Not run | Auth is configured against anonymous sign-in being disabled; live project currently has no profiles/messages. Need staging identities and working Realtime. |
| B | Refresh and recover the same conversation | Not run / unsupported by current API | No recovery-only RPC or startup recovery flow. `start_fanger_match()` could queue a user, so it is not a safe substitute. |
| C | Disconnect for 90 seconds, reconnect and catch up | Not run / unsupported | No server interruption timestamp, recovery deadline or recovery RPC. Local online resync does not prove the server accepted continuity. |
| D | More than two minutes: recovery expires | Not run / unsupported | No server-owned two-minute state/deadline exists. |
| E | Deliberate confirmed Skip | Existing UI path only | Existing UI test exercises preview interaction; no live bilateral state transition, peer notification or blocked send test was run. |
| F | Skip while disconnected | Not run against live chat | UI disables Skip offline, but server-side race/authorization behavior needs tests. |
| G | Duplicate retry and duplicate delivery | Not run / unsupported for retry safety | Realtime/history deduplicate the same server ID, but there is no client idempotency key or database unique constraint for retry identity. |
| H | Concurrent match requests | Not run | Queue primary key and `SKIP LOCKED` are useful; no multi-session concurrency test or participant-level invariant was verified. |
| I | Service restart | Not run | No staging restart window or reliable persisted active session was available. |
| J | Reconnect racing with recovery expiry | Not run / unsupported | No atomic server transition to race. It must be tested with a single locked/conditional state transition and server clock. |

## Test/build outcome

- `npm run build`: **passed** (Vite production build; source compiled). Build took 2m39s in this environment.
- `npm run test:owner`: **passed, 8/8**. These are owner API tests and do not validate chat continuity.
- `npx playwright test tests/chat-composer.spec.js -g 'club themes select readable' --workers=1`: **passed, 1/1**. This pure theme test does not launch the browser or exercise chat continuity.
- `npm test`: **not completed**. The runner began but Chromium launch stalled; generated failure contexts report `browserType.launch: Timeout 180000ms exceeded`. The timed-out process was stopped. The offline interaction test change has therefore not been browser-verified. This is an environment/browser-launch failure, not evidence that the UI test passed or that application behavior failed.
- No database migration test, Supabase integration test, two-phone test or load test was performed.

## Required next implementation gate

Before building a recovery flow, approve a **staging-only** database design and verify the staging Supabase project can issue anonymous identities and Realtime is actually connected. Keep the fan UI and provider; no provider migration is indicated yet. The reviewed implementation should include:

1. A durable session state machine with a server-written `interrupted_at`, server-owned `recovery_until = interrupted_at + 2 minutes`, and atomic, conditional transitions for reconnect, expiry, Skip and Leave. Browser time must be display-only.
2. A server heartbeat or equivalent source of liveness plus an operational server-side timeout mechanism. Explicit client disconnect alone is insufficient when the network disappears before that request is delivered.
3. A recovery-only authenticated RPC that validates the existing anonymous identity and returns an eligible active/recoverable room without queueing. Startup must call it before any user-initiated/new matching action.
4. A concurrency invariant that prevents one participant from being placed into multiple active sessions. Validate lock ordering and reconnect-vs-expiry races in Postgres, not only in React.
5. A transactional message path that inserts before acknowledgement, accepts a client-generated idempotency key with a unique constraint scoped to session/sender, returns canonical server ID/time, and supports ordered catch-up. Keep only the minimum retention required and do not enable admin-readable permanent transcripts.
6. Separate `Skip` (confirmed, immediate terminal state, notify peer, no send/recovery) from voluntary `Leave`; transport loss is neither. Re-entry into matchmaking must follow the explicit product action.
7. An explicit post-termination/interruption “request to reconnect” flow only after retention/deletion semantics, participant acceptance, expiry, decline and block/report overrides are designed and tested. It is not implemented here.

No migration has been drafted/applied in this pass because live migration state differs from local source, Auth and Realtime readiness are unresolved, and no approved staging/rollback target was supplied. This avoids increasing the project’s migration drift or changing identity/security settings by guesswork.

## Two-physical-phone staging procedure (not performed)

Prerequisites: approved staging project, approved migration deployed to staging, two phones on different network paths, two fresh anonymous identities (one per device), visible test-only build, no real users, and a rollback/cleanup owner. Do not share a persistent identity across devices; FANGER identities are intentionally anonymous and not cross-device recoverable.

1. On Phone A and Phone B, complete the fan profile and verify the app clearly indicates the staging environment. Capture only test IDs/timestamps, not private transcript content.
2. Match A/B; confirm each sees one counterpart and one conversation ID in protected diagnostic output. Exchange a unique benign marker message in both directions; verify each message appears once after server acknowledgement.
3. Refresh Phone A and close/reopen the chat. Confirm it first validates A’s identity, recovers the same room (not a new queue entry), loads missed history once and leaves B in the same room.
4. Put A into airplane mode for 90 seconds while B sends a marker. Restore A; confirm server-authorized recovery and one copy of the missed marker. Verify no Skip/Leave event was recorded.
5. Repeat with an interruption longer than two minutes. Confirm recovery is rejected by server time, no old room is silently rejoined, no send is accepted in the ended/expired state, and new matching occurs only after a deliberate action.
6. In a fresh chat, A deliberately confirms Skip. Verify immediate terminal state for both, a peer notice, no further accepted sends/recovery, and that only A’s explicit next-match action queues A again.
7. Repeat Skip while B is offline; bring B back and verify the terminal server state wins over reconnect.
8. Force an acknowledgement timeout, retry the exact same message idempotency key, and verify one database row and one displayed message. Then reconnect and ensure history plus Realtime does not duplicate it.
9. Submit simultaneous match requests from each participant and run concurrent requests for one participant; verify no duplicate queue/session and no identity participates in more than one active room.
10. With an approved operator, restart/recycle only staging services while a room is active; verify persisted state, message history and rejoin policy. Run reconnect/expiry at the same server-time boundary repeatedly and confirm exactly one terminal/active outcome.

Record build SHA, migration version, phone OS/browser, network, UTC timestamps, observed state transitions, server IDs, message counts, Realtime status and pass/fail per step. Delete test profiles/messages using approved retention procedures after evidence is captured.

## Staging-only progressive load plan (not run)

Do not use production traffic, paid load services, or an unapproved paid test. Use synthetic identities, generated non-sensitive messages, a fixed region and a capped budget approved in advance. Verify vendor quotas/limits before execution.

- **Matchmaking ramp:** 1, 2, 5, 10, then 25 concurrent synthetic users in small approved steps; each identity requests once, then polls within the agreed interval. Stop on error-rate/latency thresholds or provider quota warning. Record queue wait p50/p95/p99, match completion and unmatched rate, RPC p50/p95/p99, duplicate queue/session invariant violations, DB CPU/connection/pool saturation, lock waits, Auth errors, Realtime health and egress.
- **Existing conversations:** ramp 1, 5, 10, then 25 paired rooms; send low-rate marker messages, maintain connections, and introduce controlled reconnects/service restarts only in a staging window. Record persisted-to-ack latency p50/p95/p99, Realtime delivery latency, catch-up completeness and duplicate count, reconnect success/expiry outcomes, RPC/DB error rates, active connection count, egress and service-resource saturation.
- Run each stage long enough to expose connection/pool behavior, then stop and inspect telemetry before increasing. Do not project a user-capacity number from a short synthetic test; report the actual configuration, workload, region, duration, sample size and observed percentiles.

## Provider and cost position

Supabase remains the current provider. The current findings point to migration/Auth configuration and Realtime readiness that should be resolved before a provider decision. There is not yet benchmark evidence that Supabase itself is inadequate, so this audit makes no provider-switch recommendation and no total-cost claim. Pricing research is intentionally deferred until there is a workload model and evidence of provider inadequacy.

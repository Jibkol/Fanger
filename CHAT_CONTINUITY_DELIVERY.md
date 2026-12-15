# FANGER continuity — partial implementation and verification report

Status: **not complete, not production-ready, not deployed**. The completion standard has not been met. This document records source-level work and tests actually run; it does not assert database behavior.

## Initial findings

- Existing: browser profile in local storage; Supabase client can persist an anonymous auth session; `start_fanger_match` uses a queue with a unique user key and `FOR UPDATE SKIP LOCKED`; Postgres stores messages with UUIDs and timestamps; Realtime listens for inserts; status polling exists. Both UI and original SQL constrain messages to 2,000 characters.
- Incomplete: room restoration before matchmaking, server-presence detection/grace, message idempotency, reconciliation around subscription, block/report controls, recovery consent and scheduler-backed deletion.
- Broken/risky: room setup failures called the intentional end RPC; history had a 300-message cap; a history response could overwrite realtime arrivals. The queue's user key alone does not prove one active room per participant. Expiry timestamps and a manual purge do not prove deletion. The browser cannot reliably detect the exact instant a remote tab closes; server presence requires a defined detection threshold.
- DB required: concurrency invariants, server-controlled interruption/expiry, safe idempotent sends, safety enforcement, explicit outcomes and consensual recovery, and independently verified scheduling/retention.
- Frontend required: restoration, accurate connection states, durable pending/failed sends, safety and consent controls, and reconciliation.

## Local changes

- `src/App.jsx`: stores the joined room reference locally; on startup attempts to authenticate the existing user and verify that exact room without entering the queue. A failed or cancelled setup no longer intentionally ends a matched room. A saved but unverified room blocks starting another search. On confirmed subscription, fetches and merges history with live deliveries. Displays more accurate message-storage wording. These changes are not a server-enforced grace period.
- `src/lib/chatService.js`: history pages beyond the previous 300-message ceiling, ordered by server timestamp and ID; realtime status can trigger catch-up. Offset pagination is not a transactional snapshot and needs load/concurrency tests. This is not an idempotent sending implementation.
- `src/lib/chatMessages.js`, `tests/chat-message-merge.test.js`: deterministic client-side message-ID merge and focused unit tests.
- `supabase/drafts/20261211100000_chat_continuity_reliability.DRAFT.sql`: **design draft only, not a migration ready for execution**. No migration was added to the executable migrations directory. Do not apply this draft to any database. It sketches reservations, presence, retry keys, safety, recovery and scheduled jobs, but requires substantial correctness and security review, validation against PostgreSQL/Supabase, and revision. For example, its retention logic does not yet establish deletion 30 minutes after an ended room; report restrictions are not comprehensively enforced on future matchmaking; scheduler availability, transactional races, account recovery, heartbeat behavior and privileges remain unverified. No frontend depends on it. Its proposed functions are not available on the connected project as a result of this work.

Existing RPCs remain unchanged in the executable migration history. The current live send path still uses direct inserts; a retry after an ambiguous response can duplicate a message. A locally stored message draft/pending queue is not implemented. Do not rely on this for delivery guarantees.

## Executed tests

| Test | Expected | Actual | Result |
|---|---|---|---|
| Merge history and realtime | Duplicate server ID appears once | Once, sorted | PASS |
| Same-timestamp ordering | Deterministic ID tie-break | Correct | PASS |
| Replace stale duplicate | Latest copy; input unmodified | Correct | PASS |
| Existing owner API suite | Ten owner tests pass | 10/10 | PASS |
| Production build (before final merge-helper extraction) | Build application | Successful, 1,620 modules | PASS for that intermediate revision only |
| Final build attempt | Build final revision | Timed out during transformation with no result; process stopped | NOT VERIFIED |
| Playwright chat-composer | Browser tests complete | Timed out before reporting results; process stopped | NOT VERIFIED |
| JS syntax checks for `chatMessages.js` and `chatService.js` | Parse | Both exited successfully | PASS (not a JSX build) |

No authenticated test database or two-device testing was available; no A–O end-to-end tests were executed or newly implemented. The focused merge tests do **not** establish any acceptance scenario below.

| Acceptance test | Expected result | Actual | Result / failure detail |
|---|---|---|---|
| A Match | Two distinct eligible fans match | Not run | NOT VERIFIED: staging/auth required |
| B Exchange | Both can exchange persisted messages | Not run | NOT VERIFIED: staging/auth required |
| C Refresh | Same room restored | Not run | NOT VERIFIED: local code only |
| D 90-second reconnect | Same room | Not run | NOT IMPLEMENTED server-side |
| E Missed messages | Exactly once | Not run | NOT VERIFIED; merge unit test only |
| F Over two minutes | No automatic room restore | Not run | NOT IMPLEMENTED server-side |
| G Skip | Intentional end recorded | Not run | NOT VERIFIED; old RPC lacks reason |
| H Network loss | Does not trigger Skip | Not run | NOT VERIFIED end-to-end |
| I Retry | One persisted message | Not run | NOT IMPLEMENTED idempotent send |
| J Concurrent matching | One active room maximum | Not run | NOT IMPLEMENTED database invariant |
| K Send after end | Rejected | Not run | NOT VERIFIED under race |
| L Recovery | Explicit acceptance required | Not run | NOT IMPLEMENTED |
| M Safety | Block/report override recovery | Not run | NOT IMPLEMENTED |
| N Deletion | Expired recovery data actually deleted | Not run | NOT IMPLEMENTED/VERIFIED; no scheduled job applied |
| O Backend/realtime failure | Acknowledged messages survive | Not run | NOT VERIFIED |

## Repeatable two-device procedure — NOT EXECUTED

Use only an approved isolated staging project with anonymous auth, Realtime and a reviewed/applied migration. Never use production data or manually purge it. Use separate browser profiles/devices with distinct anonymous sessions, identical staging release and recorded clocks. Capture room IDs through approved staging diagnostics, not secrets; record timestamps, event sequence, message IDs, expected/actual and screenshots, without exporting private content.

1. A and B match; record room ID. Exchange numbered messages and confirm each appears once.
2. Turn off A's network; leave B connected. Record server-observed interruption and deadline. B sends a uniquely numbered message and sees persisted acknowledgement.
3. Restore A around 90 seconds after server-detected interruption. Verify same room and partner, ordered complete history, and B's message exactly once. Both send again.
4. Repeat with browser refresh and a full tab/browser close/reopen using the same profile; note if browser background suspension affects presence.
5. Repeat beyond the server deadline; confirm no automatic rejoin, distinguish expiry from Skip and inspect allowed recovery flow.
6. Repeat with confirmed Skip, then with explicit Leave; verify actor/reason and that neither results from network loss.
7. Interrupt a send before its response, retry with the same client id, refresh both devices; verify one persisted row and a correct pending/sent/failed state.
8. Test recovery request, explicit accept and decline, expiration, busy participants and safety restrictions; verify no silent reactivation. Test scheduler on disposable fixtures only and verify deletion directly.

Results for every step: NOT RUN. The current source cannot satisfy all steps.

## Risks, dependencies and next work

- The draft requires a redesign/review of transaction locking, security definer access, consistency across active-room reservations and legacy data, deadlock handling, safety enforcement, consent, presence reliability on mobile, retention and a safe scheduler. It must be executed and tested on isolated staging before being moved into migrations. It fails deliberately if pg_cron is unavailable.
- Anonymous identities are browser/device bound. Clearing storage or losing the auth token cannot be assumed recoverable. On startup, a transient authentication/load failure requires a later reload; matching is intentionally blocked while the saved room is unverified. A stale saved reference may need explicit safe recovery UI.
- Realtime history paging and merge reduce a client-side gap but do not prove exactly-once delivery or consistency during concurrent writes. Failed catch-up is not automatically retried until another subscription or reconnection. Database acknowledgements and server idempotency are still essential.
- Presence based on heartbeats detects absence only after a server-defined threshold; it cannot determine the exact instant of network loss or tab closure. A visible countdown must not be authoritative.
- Existing anonymous Auth and Realtime configuration was previously observed as unavailable/unhealthy, but not rechecked for this report. Approval and a dedicated staging environment are required to change settings or apply migrations.
- Reports currently have a table but no accessible controls in the inspected chat; the proposed server-side safety code is not active. No moderation guarantees are made.
- Existing stored message and report TTLs are 24 hours and 90 days respectively in initial schema, with a manual purge only; actual deletion is unverified. Neither expiry timestamps nor this draft imply verified deletion. Owner aggregate tests did not query chat content.

## Capacity preparation — no load test executed

Long-term target only: 500,000 concurrently connected fans and roughly 250,000 one-to-one rooms. It is not a capacity claim. In a separately approved isolated environment, begin with small synthetic cohorts and progressively increase only after passing latency, failure and budget thresholds. Measure separately matchmaking bursts/fairness/duplicate rooms, established idle sessions, Realtime connection count and reconnect storms, message throughput and p50/p95/p99 latency/error/duplicate/loss rates, database CPU/IO/locks/connection pool/storage, recovery/cleanup batch duration and deletion lag, and incremental infrastructure cost. Establish stop thresholds, observability and a cost ceiling before each increment; obtain approval before any paid capacity, public traffic, deployment or expensive test.

## External changes

No connected-project migration, Auth/Realtime configuration, production data, deployment, billing or infrastructure purchase was performed. No secrets were requested or exposed.

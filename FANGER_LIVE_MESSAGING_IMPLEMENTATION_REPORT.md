# FANGER live messaging — implementation and test report

## Outcome

**Incomplete; not verified end-to-end and not ready to deploy.** The existing Supabase architecture is retained. No connected database, production settings, deployment or actual users' private data were accessed or changed. This work did not use a real Supabase staging service or two genuinely separate browser sessions. The tests below use isolated database fixtures, not evidence of working live messaging. The environment has no available Docker/Supabase CLI or approved isolated Supabase project. A dedicated staging environment and explicit approval to apply migrations there are necessary to complete the requested two-browser test without modifying production.

## Changes made

### Main chat screen
`src/App.jsx` removes the hard-coded sample partner, scripted greeting and generated response from the main chat. The conversation initially shows no active match, with the composer disabled until a real room has been joined. The existing match button, reply/reaction/report UI, layout and branding are retained. Live data is never replaced with a fabricated response. The older, explicitly separate development-only two-user simulation still exists under `src/preview`; it is not wired to the main chat or the production build and was not used to claim actual messaging.

### Idempotent send design and client path
- `supabase/drafts/20261212150000_idempotent_live_messages.DRAFT.sql` is a **guarded, non-executable SQL draft**, not an applied or approved migration. It adds a client-message UUID and per-sender uniqueness, a security-definer send RPC with empty search path and authentication, participant, active-room, body and reply-target checks. It derives sender and timestamps on the server. A retry with the same key and payload returns the original message, including after room end; changed payload with the same key is rejected. It revokes direct message INSERT for the listed client/PUBLIC roles and checks effective INSERT column access before completing. Full inherited role, SET ROLE, function ownership, concurrent request, staging and rollout review remains required.
- `src/lib/chatService.js` now calls `send_fanger_message`; it does **not** fall back to the old direct insert if the RPC is absent. In the connected schema previously inspected this RPC is absent, so the modified client cannot send there. This fail-closed source change must not be deployed by itself.
- `src/lib/messageAttempt.js` and `src/App.jsx` use a cryptographically generated browser UUID for an in-memory send attempt, retaining the same key for an unchanged retry. Double submissions are guarded while a request is pending; message display uses existing server-ID reconciliation. Reload loses the attempt and its draft: this is **not a durable outbox**, does not guarantee safe retry across reload/devices, and must not be advertised as such. Network failures are treated as unconfirmed, not definitely failed.

### Existing source paths, not new evidence of functioning service
- Anonymous Supabase Auth: `src/lib/supabase.js` calls anonymous sign-in and profile upsert. A successful real Auth session or current provider settings were not verified. Fan credentials remain browser-storage based, not HttpOnly.
- Matchmaking/room lookup: `src/lib/chatService.js` and earlier migrations call `start_fanger_match`, `leave_fanger_match_queue` and `get_fanger_match_partner`. The previous metadata review found the two helper RPCs absent from the connected database. Queue concurrency and unique active-room invariants are unverified. This work did not repair those races or provide safety-based match exclusion.
- Participant-only messages: local migration policies and the draft RPC were exercised against simulated Auth role context, not actual Supabase PostgREST/Auth/Re­altime. Client-provided Realtime filters are not authorization.
- Realtime: existing code subscribes to message INSERTs, loads history after subscription and deduplicates server IDs. No actual Realtime connection or isolation test ran. Offset pagination and network failure scenarios need further work.
- Replies and reactions: existing local interaction migration provides same-room reply validation, 12 approved reaction choices, unique message/user reaction key, participant-validated RPC, RLS and proposed publication. It is not applied to the previously inspected connected project. End-to-end behavior remains unverified.
- Typing indicators: **not implemented for live users**. The old local fake typing response was removed with the demo. A privacy-safe, participant-authorized ephemeral design and real cross-user test remain required.
- Skip and Report: existing Skip closes a room through `end_fanger_match` before searching; the report UI calls the locally defined report RPC. Previous connected metadata did not contain that report RPC. Correct handling of races, ambiguous responses, queue cancellation, report feedback, repeat abuse and rematch/recovery exclusions remains unverified; no complete moderation workflow is claimed.

## Verification

| Test | Result | Interpretation |
|---|---|---|
| Node helper/mock tests (`node --test tests/*.test.js`) | **33 passed, 0 failed, 0 skipped** | Includes two in-memory retry-key helper tests; not actual Supabase integration. |
| Local SQL tests (`tests/integration/idempotent-messages.mjs`) | **10 passed, 0 failed** | Disposable PGlite with simulated Auth functions and fake fixture UUIDs. Prior local migration files and a copy of the guarded draft with the guard removed **in memory only**. Checks participant send/read, same-key retry, changed-payload rejection, outsider denial, direct-insert denial, reply validation, empty body and ended-room behavior. No real Supabase, concurrency or two-browser test. |
| Frontend production-mode build | **Passed** | Cloud settings empty; generated to `/tmp/fanger-chat-final`. Not deployed and not proof of cloud behavior. |
| Actual two-browser Supabase Auth/match/message/Re­altime test | **0 run** | No isolated Supabase service/test users supplied. No production writes. |
| Live typing, mobile/browser UI, reactions/report/Skip end-to-end | **0 run** | Not verified. Existing browser tests for the former local demo are stale and need revision. |
| Concurrent duplicate sends, cross-session idempotency race and transaction/policy review | **0 run** | Sequential PGlite checks do not establish concurrency safety. |

The first attempt to start the database test encountered an environment/startup error, and a subsequent command exited without results. A later isolated run completed with the 10 results above. No production database activity occurred.

## Major blockers before end-to-end acceptance

1. Provide or approve an isolated Supabase staging environment with anonymous Auth, Realtime, separate test browser identities and no real user data. Do not provide passwords, authenticator codes, service-role credentials or secret keys in chat.
2. Review and apply ordered local migrations **to staging only**, including grant hardening and a reviewed versioned successor to the guarded send draft. Check effective direct/inherited/column privileges, security-definer ownership, role switching, idempotency uniqueness across concurrency, and rollback.
3. Fix matching atomicity, queue cancellation and active-room invariants; add report/block exclusions. Implement authenticated, participant-limited live typing. Complete reliable history and durable retry/outbox behavior, with privacy-conscious storage and duplicate handling.
4. Run two genuinely separate browser contexts against staging: anonymous sign-in; matching; mutual sends; reconnect and retry; outsider RLS and realtime denial; typing; replies/reactions; Skip; report; abuse/race checks. Test mobile and real browser behavior, keeping private messages out of reports/logs.
5. Independently review security and release/rollback. No connected production application or deployment without explicit approval.

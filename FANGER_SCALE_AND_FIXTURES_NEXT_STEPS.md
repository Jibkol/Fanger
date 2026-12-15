# FANGER: 100,000 concurrent users and real fixtures

## Scope and current facts

Target is 100,000 people concurrently connected, not merely 100,000 accounts per month. Actual capacity is unknown: no 100,000-user test has run. Supabase staging contains the profile/chat foundations described in the launch report; its fixture cache and group tables are absent, and its Edge Function listing is empty. The preview has Supabase intentionally disabled and cannot demonstrate online messaging or real fixtures. The fixture provider key was not retrieved or tested in this interval. The fixture runtime requires 24 independently verified provider club IDs and a configured quota window; these are not currently verified. The guarded fixture draft intentionally fails closed and must not be blindly applied.

## Candidate—not implemented—scaling architecture

- Cloudflare serves/cache-controls static frontend assets and offers distributed WebSocket infrastructure. Never cache authenticated responses or chat content. Preserve deployed-asset refresh/recovery.
- One possible design uses sharded Cloudflare Durable Objects with the WebSocket Hibernation API; chat sessions map consistently to room-specific objects. Authorize each connection server-side, enforce membership, throttle abuse, deduplicate messages, use persistent storage, and support disconnected clients. This is a change from current Supabase-only-backend decisions and requires explicit approved architecture before deployment; do not silently replace existing chat or remove Supabase.
- Keep Supabase as authoritative identity, persistent records, and moderation source unless a separately approved design changes that. Supabase connections, database writes, throughput, failover, retention and egress can still limit the total. A proxy or load balancer cannot bypass provider quotas.
- Test isolated paths in stages; measure connection count, per-user multiple tabs, rate, p50/p95/p99 delivery latency, burst reconnects, recovery, authorization isolation, data loss, persistence, resource use and cost. Never run 100k load on user infrastructure without authorization, provider quota checks and an agreed budget. Targets are not measured results.
- Under a surge beyond safe capacity, degrade gracefully (e.g. bounded admission with a clear queue and retry, without fabricated counts), preserving existing chats and private content; no guarantee every visitor can be served. Alerts should monitor capacity and spend; no cost commitments without owner approval.

## Cost illustration—not a quote or capacity claim

Cloudflare Workers Paid starts at $5/month per account, with additional usage charges (https://developers.cloudflare.com/workers/platform/pricing/). Cloudflare's Durable Objects pricing describes a 20:1 billing ratio for incoming WebSocket messages, 1 million included paid requests/month and $0.15 per additional million (https://developers.cloudflare.com/durable-objects/platform/pricing/). In a hypothetical steady 100,000 users each sending one incoming message per minute for 30 days, 4.32 billion incoming messages / 20 = 216 million billed Durable Object message requests; after the 1 million included, the request component alone is roughly $32.25/month. This excludes connection/reconnect and other requests, Worker costs, object active duration, database, persistence, storage, bandwidth from other providers, logging, fixtures, moderation, tax, and load tests; real costs and capacities may differ drastically. Verify current pricing and account-specific limits before purchase. The free Durable Objects allowance is 100,000 requests/day; opening 100,000 connections can alone consume that allotment before other activity. Do not assume 100k-user free service is reliable.

## Next implementation gates

1. Reconcile staging's three applied migration ledger entries with local source before more changes; complete secure matchmaking, identity, Realtime, moderation and actual independent-user staging tests. Current chat is incomplete.
2. Reconcile the fixture/cache/community drafts, review SQL, configure a free-quota budget, verify all required provider IDs without fabricating data, deploy necessary Supabase functions using a secure server-side key and check one bounded real sync. Never expose the key in outputs. No fixture key validity claim until an authenticated server-side test is completed.
3. Cloudflare account access: this Arena environment reports Cloudflare connector unsupported; no Wrangler executable or Cloudflare API token was found in the environment. Do not ask for credentials in chat. For actual Cloudflare work, an authorized operator can securely authenticate Wrangler in the workspace through an appropriate supported mechanism or run reviewed commands themselves. Account/project selection and paid-plan/spend decisions require owner approval; no services created here.
4. Treat Cloudflare as an architectural proposal, not existing deployed functionality. Test privacy, correctness, offline/reconnect and load behavior before claiming capacity or production readiness.

## Latest local fixture work

Added `supabase/functions/_shared/club-resolution.js`, a conservative local suggestion helper that refuses ambiguous matches and never marks a candidate as verified/enabled, plus `tests/club-resolution.test.js`. It is **not yet connected to a live discovery or sync workflow**, does not obtain provider IDs and does not display fixtures. `node --test --test-concurrency=1 tests/club-resolution.test.js tests/supabase-fixture-runtime.test.js` passed 11/11 local/mock cases; cloud-disabled frontend build passed. No provider key was accessed, no Highlightly call made, and no staging fixture tables, functions or deployment were created. Current UI source contains a discussion-room design with fixture header, match-centre link, message composer, join and reporting controls, but backend, Realtime and real fixture data are not operational or verified.

## Checks in this interval

- Existing Highlightly runtime enforces verified mappings and fails closed; local fixture runtime tests 7/7 passed (mocks only).
- Read-only staging check: `fixture_cache`, `fixture_tracked_clubs`, `football_groups` not present. Staging Edge Function list empty. No API-key test, provider call, migration or cloud configuration change was performed.
- Supabase connector is enabled. Cloudflare connector lookup returned unsupported; `wrangler` not found and presence check showed no Cloudflare token in this environment. No secrets were read or printed.

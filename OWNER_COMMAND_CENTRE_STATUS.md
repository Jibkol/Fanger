# FANGER Owner Command Centre — implementation status

**Status date:** 10 December 2026  
**Implementation scope:** source-only local work. No Vercel project, Supabase setting, remote migration, account, secret, paid service or deployment was created or changed.

## Summary

The existing locked owner shell has been replaced by a branded `/owner-portal` experience and a private-access source foundation. It is **not a production-ready or fully connected command centre**. Because the current project has no deployed owner backend, no owner is provisioned, and telemetry/finance/moderation integrations do not exist, every unavailable value stays blank with an explicit source status rather than being fabricated.

The current portal can display only two metrics after server configuration and owner login: the exact count of `profiles` rows and exact count of `chat_sessions` rows with status `active` and a future expiry. That second measure is a database session count, **not** connected fans or live sockets. New profile registrations within a selected range are also counted from `profiles.created_at`. All other metrics remain unconfigured/unavailable.

## Routes created

- `/owner-portal` — overview
- `/owner-portal/audience`
- `/owner-portal/clubs`
- `/owner-portal/fans`
- `/owner-portal/conversations`
- `/owner-portal/analytics`
- `/owner-portal/safety`
- `/owner-portal/operations`
- `/owner-portal/advertising`
- `/owner-portal/finance`
- `/owner-portal/reports`
- `/owner-portal/settings`

The routes share a responsive sidebar/topbar, global date-range and comparison controls, navigation search, a privacy notice, error/empty states, and the FANGER navy/royal-blue/cyan visual treatment. Public pages remain on the existing SPA route. The portal and full catalogue lookup are lazy-loaded to keep their payload out of the initial public route bundle.

## Security / authentication foundation

A same-origin Vercel Node BFF was selected instead of browser-direct privileged Supabase access because the requirement calls for an HttpOnly owner session. Source is in `api/owner/[...path].js`.

Protected `session` and `overview` requests:

1. decrypt an AES-256-GCM authenticated session cookie;
2. refresh Supabase tokens as needed and ask Supabase Auth to validate the user;
3. require a verified `aal2` claim (TOTP MFA);
4. query `owner_roles` using the server-only service key and require `role='owner'` on every protected request;
5. write login events to the existing `owner_audit_log` table.

Cookies are `HttpOnly`, `SameSite=Strict`, `Secure` on HTTPS, host-only in production and expire after eight hours. Password and MFA mutations require a matching Origin. No public owner registration, signup endpoint, service key, encryption key or owner credential is included in client code or repository values.

The current login gate expects an already provisioned Supabase email/password owner and an already verified TOTP factor. There is no self-service owner creation or TOTP enrollment page. The small in-memory login limiter is only a per-function-instance supplement; it is **not distributed rate limiting** and is not sufficient for production by itself.

For local walkthroughs only, the Vite development build exposes an **Open local UI demo** action at the login gate. It bypasses no server endpoint because it establishes no owner session, performs no privileged request, and shows no synthetic connected metrics. The persistent banner says **LOCAL DEMO · NOT AUTHENTICATED**. The action is guarded by `import.meta.env.DEV` and is omitted from production builds; it is not a demo user/account or a substitute for real auth.

## API source

| Endpoint | Current behavior |
|---|---|
| `POST /api/owner/login` | Supabase password exchange; generic denial; checks owner role; requires verified TOTP challenge before establishing owner session. |
| `POST /api/owner/mfa` | Completes the Supabase TOTP challenge, requires AAL2, writes an audit row, then issues the owner cookie. |
| `POST /api/owner/logout` | Revokes the current Supabase session where possible and clears cookies. |
| `GET /api/owner/session` | Server-validates JWT/user, MFA assurance and owner role. |
| `GET /api/owner/overview` | Server-authorised exact counts from existing profile/session tables plus explicit unconfigured statuses. Never queries `chat_messages`. |

`vercel.json` contains the portal SPA rewrites and no-store/security headers for owner API paths. Vercel has no FANGER project yet; none of these functions is live until separately configured and deployed.

## Environment variables required later

Browser/public variables (safe to expose in a built client):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Server-only deployment variables (must not use a `VITE_` prefix):

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OWNER_SESSION_ENCRYPTION_KEY` — unique 32-byte key encoded as exactly 64 hexadecimal characters.
- `PUBLIC_APP_ORIGIN` — exact production origin, recommended to avoid deriving it from request headers.

Only variable names and descriptions are present in `.env.example`; no real values were added.

## What is implemented vs. pending

### Implemented in source

- Private route and fail-closed login/access states; no public registration.
- Responsive dashboard shell and module routes with visible not-configured states.
- Date-range selection and prior-period window passed to overview API; current/previous exact profile counts where a range is provided.
- Local catalogue search with stable club IDs, explicitly separated from supporter metrics.
- AAL2/owner-role gate, encrypted HttpOnly cookie flow, origin checks, generic access denial and login audit writes.
- Profile/active-session counts from existing schema only. Exact zero is rendered as zero only when a successful `Content-Range` count was received.
- API unit tests for cookie encryption/expiry, unauthenticated denial, origin protection, non-owner denial before data queries, MFA, audit event creation, and the permitted overview query set.

### Partial / integration pending

- The overview uses real schema-backed row counts if deployed and configured, but it does not yet provide a cached daily business summary, chart history, accurate live-presence count, visitor metrics, location aggregates, active-fan cohorts, costs or capacity.
- Audience, clubs, fans, chat, analytics, safety, operations, ads, finance, reports and settings routes currently explain the missing data sources. The club catalogue search is working, but is not fan analytics.
- Requested analytics: an aggregate `profiles.primary_club` × optional `profiles.goat_choice` cross-tab (e.g. Chelsea / Lionel Messi, Arsenal / Cristiano Ronaldo). The free-text `favourite_player` is deliberately not conflated with GOAT choice. Country × player is explicitly deferred; the profile schema does not collect fan country, and location must not be inferred. Source-only implementation now exists in the owner API and `20261210180000_owner_club_goat_aggregate.sql`; it requires a reviewed staging migration before it can return connected counts. The SQL suppresses cells below five and the API returns only aggregate rows, never profile IDs or chat content. The migration is not applied; connected profile count is zero, so no genuine choice totals are currently available.
- Exact profile counts are a prototype integration. At growth, replace repeated exact counts with indexed, server-side rollups/materialized aggregates and monitor their cost/latency.

### Not implemented

- Fan directory API, account suspend/ban/reinstate, reason capture and structured account-action audit records.
- Audience acquisition/activity events, retention cohorts, funnels, geography, country drill-down or world map.
- Matching/conversation/recovery/message-delivery event pipeline; no message content is read by the portal.
- Safety report review/assignment/resolution workflow, block enforcement, moderator roles or escalation process.
- Live API/Realtime/DB/queue/WebSocket/job/incident telemetry or tested capacity/headroom. 500,000 connected fans / 250,000 conversations remain targets, not measured capability.
- Google AdSense API integration, policy warnings, payout records, placement registry, financial ledger, expense import or FX source.
- CSV/PDF reports, scheduled jobs, staff RBAC, device/session management, MFA enrollment/recovery workflow or audit-log viewer.

## Tests and checks

- `npm run build` — passed after implementation; portal and club catalogue split into lazy chunks. Build still reports plugin timing diagnostics; initial public JS is approximately 405 kB uncompressed / 116 kB gzip in this build.
- `npm run test:owner` — **8 passed, 0 failed**.
- Playwright browser tests — **not verified**. Browser/Chromium startup timed out in the environment; no browser pass is claimed.
- No deployed API test, live Supabase MFA test, RLS/security penetration test, Google API test, load test, restore drill, screen-reader audit or mobile device test has run.

## Required next steps before production

1. Create/approve the Vercel project separately, configure the server-only variables securely, and deploy only after review.
2. Manually provision the initial owner and verified TOTP factor; confirm Auth provider and signup settings are consistent with no public owner registration.
3. Verify production cookie behavior, HTTPS, origin allow-list, session refresh/revocation, MFA, login throttling and direct API denial in a staging project.
4. Review schema changes needed for account actions, staff roles, moderation workflow, indexes/rollups, event definitions and retention before writing migrations.
5. Integrate and validate each third-party or telemetry source separately; keep unavailable modules visibly unavailable until measured data arrives.
6. Resolve outstanding FANGER fan identity, Realtime, migration-drift, abuse, retention and safety blockers from `FANGER_PHASE0_AUDIT.md` before representing the platform as live chat.

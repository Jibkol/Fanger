# FANGER

A football-fan connection product prototype. Brand assets and UI are original to this build; club marks are text monograms, not copied crests.

## Run locally

```bash
npm install
npm run dev
```

## What's included in this milestone

- **Phase 1 — Foundation:** responsive FANGER landing page, brand system, accessible three-step onboarding and local-only identity editing/deletion.
- **Phase 2 — Identity/catalogue groundwork:** searchable starter club directory with country/league labels and favourite-player/GOAT/history prompts. Club data is illustrative, not a complete licensed catalogue. Profile sync code is ready, but anonymous Auth is disabled so the current profile remains local.
- **Phase 3 — Chat UX + backend groundwork:** clearly labelled local simulated conversation, composer capped at 2,000 characters (aligned with the database check), and report/block/end controls. Supabase has server-side queue/matching and end-session RPCs plus a Realtime publication for messages, but the UI is not wired to these services and no real users can match yet.
- **Phase 4 — PWA/reliability groundwork:** install manifest, install affordance, service worker shell and offline notice. 90-second reconnect is shown only as a UI state; it is not a live reconnection implementation.
- **Phase 5 — Owner Command Centre (source-only foundation):** a branded, responsive `/owner-portal` shell with twelve module routes, honest unavailable states, date controls and a private login/MFA gate. A Vercel serverless BFF source verifies Supabase users, `owner_roles.role='owner'`, AAL2 and writes login audit events; it issues encrypted HttpOnly/SameSite cookies. The Vercel project is not deployed/configured, no owner is provisioned, and the dashboard is not production-ready. The overview can report only exact profile and active-session row counts once its server-only credentials are configured; other metrics stay unavailable.

## Backend / deployment status

A dedicated **free-tier Supabase project** named `fanger` (ref `ikpgzbvrjgwztzokwzui`) exists in `eu-west-1`. Migrations `20261210162026_initial_fanger_schema` and `20261210162356_matchmaking_and_realtime` are applied; local migration `20261210170000_chat_match_client_rpcs.sql` is still unapplied. RLS is enabled on the seven public FANGER tables. Anonymous Auth is disabled, and Realtime health metadata last reported `db_connected:false` and `replication_connected:false`; live chat is not verified. No scheduled purge job exists.

The owner API source is a Vercel Node function at `api/owner/[...path].js`. It expects server-only `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and a unique 32-byte hex `OWNER_SESSION_ENCRYPTION_KEY`; these must be configured in a server-side secret store, never in `VITE_*` browser variables. An owner Auth user and verified TOTP factor must be manually provisioned and granted the existing `owner_roles` role. The API source is not deployed, no Vercel project was changed, no remote settings or migrations were changed, and no credentials were created. Do not present this as a production owner console or live chat service.

## Owner Command Centre security and data status

- Available routes: `/owner-portal`, `/owner-portal/audience`, `/owner-portal/clubs`, `/owner-portal/fans`, `/owner-portal/conversations`, `/owner-portal/analytics`, `/owner-portal/safety`, `/owner-portal/operations`, `/owner-portal/advertising`, `/owner-portal/finance`, `/owner-portal/reports`, and `/owner-portal/settings`.
- There is no public owner registration. Protected API requests require a valid Supabase session, verified owner role and `aal2` MFA. The API checks the role server-side on each protected request. Browser sessions are kept in AES-GCM-encrypted `HttpOnly; Secure; SameSite=Strict` cookies; HTTPS is required in production.
- No service-role key, encryption key, AdSense secret, owner email/password or test data is included in the repository. The sample environment file lists names only. Login requires owner account provisioning and an enrolled TOTP factor outside the portal.
- Overview counts for profiles and active, unexpired chat-session records are the only metrics backed by current schema. They require the server environment above. Online socket counts, visitors, active-fan cohorts, countries, message delivery, revenue, expenses, alerts and capacity are unavailable. No private message content is queried by the owner overview.
- Account suspension, staff access, moderation queues, analytics events, AdSense, payout/expense records, reports/exports, incident monitoring and capacity metrics are not implemented yet. Database-backed fan management is also not enabled.
- Local verification: `npm run build` passed; `npm run test:owner` has 7 API unit tests. Browser tests could not complete in this environment (Chromium startup timeout); do not treat them as passing.

No external font, icon CDN, analytics, ad script, or image asset is loaded. Optional analytics are not included. The local demo profile is stored in `localStorage`; it should not be described as a server-backed account or guaranteed anonymous service.

# FANGER delivery status — phases 1–5

## Built in this workspace

| Phase | Delivered now | Not yet a live capability |
|---|---|---|
| 1 — Foundation | Responsive editorial landing page; FANGER visual system; three-step accessible identity setup; local edit/delete. | No server-backed identity/recovery. |
| 2 — Identity/catalogue | Searchable starter club list with league/country, text monograms rather than unlicensed crests, favourite player, optional GOAT/years/club story; Supabase profile-save/delete adapter. | Full licensed catalogue and source provenance. Supabase anonymous Auth is disabled, so the current profile remains local. |
| 3 — Core chat | Local-only sample chat, composer, end/report/block UI and safety copy; Supabase queue/match/end RPCs, RLS-protected message tables, and message Realtime publication. | Client wiring, anonymous Auth, live delivery, participant-facing profile disclosure and moderation operations. No real fan is connected. |
| 4 — Reliability/PWA | Install manifest, service worker, offline indicator and reconnect-state UX. | Durable reconnect state, server-side TTL cleanup, tested iOS/Android install and network recovery. |
| 5 — Owner operations | Branded `/owner-portal` and twelve module routes; no fake metrics; server-side Vercel BFF source with password + AAL2 TOTP gate, owner-role check, encrypted HttpOnly/SameSite cookie, login audit write, and exact-count overview for existing profiles and active session records. | BFF is not deployed/configured; no owner identity/MFA factor is provisioned; other analytics, fan controls, moderation, Ads, finance, reports, operations telemetry and staff RBAC remain unavailable. |

## Verification

- `npm run build` — passed after the owner portal was split into a lazy-loaded route. The owner catalogue is a separate chunk; the public app does not eagerly load it.
- `npm run test:owner` — passed: 8 API unit tests covering encrypted/expiring cookies, fail-closed unauthenticated access, origin validation, non-owner denial, MFA/AAL2, audit writes and only schema-backed overview queries.
- `npm test` — **not verified for the current tree**. The browser suite started but did not complete before timeout; an owner-only Playwright run also timed out during Chromium startup. Do not treat historical six-test results below as current.
- `npm audit` — historical result: 0 reported vulnerabilities after the build-toolchain upgrade; not rerun in this implementation turn.
- No full visual browser review, assistive-technology audit, live MFA/role integration test or deployed API integration test has run.
- Supabase: created the approved free-tier `fanger` project in `eu-west-1` (ref `ikpgzbvrjgwztzokwzui`); applied migrations `20261210162026_initial_fanger_schema` and `20261210162356_matchmaking_and_realtime`; verified seven tables have RLS enabled, three functions exist, the Realtime publication includes messages, and anonymous users cannot execute matching RPCs. No Vercel project was changed and no deployment was made.

## Blocking inputs for genuine phases 2–5

1. Enable anonymous Auth in the dedicated project (currently disabled; no fake login has been added). The connector used here does not expose this Auth setting.
2. Confirm message/report retention policy. The migration has expiry columns as a starting point, but no purge scheduler is enabled.
3. Select an approved club/player catalogue and crest/licensing approach.
4. Set minimum age/country policy and owner MFA/recovery procedure before public access.
5. Approve a Vercel project/deployment separately; no deployment was requested or made.

Until those are resolved, the app remains an explicit prototype: the profile stays local in the browser and conversations are simulated, while the Supabase match RPCs remain inaccessible to ordinary users because anonymous Auth is disabled. The applied schema is a foundation, not a complete or production-ready service.

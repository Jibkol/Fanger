# FANGER — Engineering status and correction report

**Assessment date:** 10 December 2026  
**Scope:** workspace inspection plus the specifically authorized branding, palette, composer-limit and real-time typing corrections.  
**Bottom line:** FANGER remains a polished, responsive **prototype with backend foundations**, not a functioning live chat product. The visible 500-character composer restriction/count and lower-case wordmark have been corrected; accessible navy/cyan tokens and PWA/metadata branding have been updated. The typing-indicator correction could not be safely completed: there is no verified live chat transport, anonymous Supabase Auth is disabled, and the recorded Realtime health details showed database/replication connections disconnected.

> **Owner Command Centre addendum (10 December 2026):** `/owner-portal` now has a source-only, responsive multi-module shell and a Vercel serverless BFF foundation. Protected owner APIs verify Supabase identity, `owner_roles.role='owner'` and AAL2, use encrypted HttpOnly/SameSite cookies, and write login audit records. The overview query is limited to exact profile and active-session counts from existing tables; all other modules show truthful unavailable states. No Vercel project, owner account, server secrets, remote Auth settings, migration, deployment or billing change was created. See `README.md` for environment requirements and current limits. The rest of this document is an earlier assessment snapshot.

## Completion snapshot

| Area | Status | Evidence / boundary |
|---|---|---|
| Landing page and visual identity | Implemented, locally verified | React/Vite UI, refreshed navy/cyan design tokens, responsive layouts, FANGER wordmark. |
| Onboarding and local identity | Implemented; cloud persistence unavailable | Three-step flow and localStorage profile. Profile adapter exists, but cloud save depends on anonymous Auth, which is disabled. |
| Chat experience | Demo only | In-browser simulated partner and canned replies. No actual second user, server message delivery, or conversation persistence. |
| Matching and Realtime | Database foundation only | Supabase schema/RPC/publication exist; UI is not wired to them. Health detail snapshot reported `db_connected:false` and `replication_connected:false`. |
| 90-second reconnection | UI simulation only | Local countdown / interruption controls; no transport reconnection or state recovery. |
| Safety/reporting | Prototype interface + schema | Report/block actions in the demo are local-only; RLS/schema groundwork exists but no live moderation workflow or review team. |
| Owner operations | Source-only foundation; not deployed | Private `/owner-portal` modules, server-side BFF, owner-role/MFA gate, encrypted HttpOnly cookie design and audited login source exist. No Vercel project, provisioned owner, server secrets, or connected metrics pipeline. |
| Deployment and monetization | Not implemented | No FANGER Vercel project was found in the project lookup; no deployment, ads, paid resource, or billing change was made. |

## Requested corrections

### Brand and PWA
- Changed the visible brand wordmark to **FANGER**.
- Updated the HTML title, description branding, PWA `name` / `short_name`, favicon colors, browser theme color and manifest theme color. Updated the service-worker cache key so an eventual service-worker update can retire the old shell cache.
- Lowercase/camel-case strings remain where they are code identifiers or ordinary prose (for example localStorage keys and sentence-case copy); the brand lockup and browser-facing title/metadata use FANGER.

### Palette and accessibility
- Reworked shared design tokens and the many general-purpose page colors toward Chelsea blue (#034694), electric cyan, pale blue-white surfaces and blue-gray neutrals. Club-specific crest colors and the alert/error rose remain intentionally separate.
- The stronger dark cyan token is used for small accent text; the brighter electric cyan remains primarily a fill/illustration accent with dark text. Added a visible `:focus-visible` outline.
- This is a code-level palette correction, **not a certified accessibility audit**. No screen-reader, keyboard-only, automated WCAG scan, or full contrast matrix has been run. Some decorative or tiny secondary labels still need a focused contrast review.

### Message length
- Removed the old 500-character composer limit and the visible `current/500` count.
- The composer now accepts up to 2,000 characters, matching the existing SQL check on `chat_messages.body` (`char_length(body) between 1 and 2000`). This is a maximum payload safeguard, not evidence that messages can currently be sent to the database: the UI remains a local simulation. No schema change or removal of the server-side safeguard was made.
- Added a Playwright regression that fills the composer with 1,000 characters and confirms the old 500-character cap is gone.

### Typing indicator
- **Not implemented.** Repository inspection found no app-level realtime chat channel or existing WebSocket connection in the client. The only Realtime foundation is a database publication for `chat_messages`; it is not wired into the React chat. Realtime requires authenticated/private-channel authorization for a safe participant-only event path; anonymous Auth is disabled and the health snapshot also showed disconnected database/replication details.
- Adding a client-only animated indicator would be a fake demo, not the requested event-driven signal. No fake indicator was added. A safe implementation must wait until an authenticated chat channel exists and can be tested end-to-end. At that point it should publish only a boolean typing state (never message text), throttle state changes, expire remote state, and clear on send/stop/leave/disconnect/reconnect.

## Detailed engineering assessment

### 1. Brand, design, responsiveness
- The application is a React/Vite single-page app. The editorial landing page, onboarding, local chat preview and owner-console shell are built in the workspace.
- The shared palette now centers on navy/cyan with bright surfaces and blue-gray neutrals. The landing and chat layouts use responsive CSS breakpoints. Playwright exercises a 390-pixel-wide mobile viewport and confirms the primary action/onboarding remain available; that is a smoke test, not broad device/browser coverage.
- Club marks are text monograms with illustrative club colors, not official/licensed crests. The starter club list is not a comprehensive or source-verified catalogue.
- A PWA manifest, SVG favicon, and service worker exist. Install affordance and offline messaging are present, but actual installation and offline/update behavior have not been validated on iOS/Android devices.

### 2. Onboarding and identity
- Onboarding collects a club, favourite player, optional GOAT choice, years supported, a short club story, and a chat nickname. The profile is stored in browser `localStorage`; the user may edit/delete it locally. A generated nickname is used when no nickname is entered.
- This is not an account/recovery flow. There is no demonstrated durable identity across devices, identity verification, age gate, or tested privacy/consent lifecycle. Player suggestions are generic rather than filtered by the chosen club.
- A Supabase profile adapter attempts anonymous sign-in and profile upsert, but anonymous Auth is disabled in the connected project. The browser test verifies that the UI truthfully reports local-only save when auth is unavailable.

### 3. Chat UX and live matching
- The visible chat is explicitly marked preview mode. Its sample partner is not a person; the first message and subsequent prompts are generated locally. Messages disappear on leaving the preview. Composer/send, end, report and block controls are demo interactions, not live service actions.
- The 500-character cap/count are removed; 2,000 characters matches the present database constraint. The >500 text regression is verified only in the local UI.
- No client chat subscription, live send/receive path, participant profile disclosure flow, typing event, or actual matchmaking call is wired into this screen. The server-side `start_fanger_match` and `end_fanger_match` RPCs are foundation code, not proof of a usable user flow.
- The product copy and demo should not be described as live chat or a real stranger-matching service.

### 4. Reconnection and persistence
- The UI can simulate a connection interruption and show a 90-second countdown / retry state. The displayed behavior is local state only. No socket transport, retry backoff, session rejoin, missed-message catch-up, or reconnect integration test exists.
- Local profile data persists in the same browser via localStorage. Chat messages are not persisted. Database session/message expiry fields are set to 24 hours in schema, but expiration columns do not delete records by themselves.
- The schema includes a manual purge function; migration comments explicitly defer scheduling pending review. No scheduled cleanup job was verified.

### 5. Owner dashboard and operations
- Owner console is intentionally unconfigured and shows dashes instead of fabricated values. There is no client-side password or demo admin shortcut.
- `owner_roles` and `owner_audit_log` tables/RLS foundations exist. No owner provisioning, MFA/recovery workflow, operator tools, audit-event pipeline, consent-aware analytics, or measured dashboard is implemented or tested.

### 6. Security and privacy
- SQL migrations enable RLS on profile, chat-session, chat-message, safety-report, owner-role, and owner-audit tables. Policies scope profile access to the user, session/message access to participants, inserts to authenticated senders in active sessions, and report creation to the reporter. Matching queue access has no client policies; matching is intended to occur through server-authoritative functions.
- The database constrains message body length to 1–2,000 characters and includes report-detail limits. Message/session/report expiry columns are present. These are schema-level safeguards; live adversarial tests, rate limits, spam controls, abuse monitoring, retention execution and moderation operations were not demonstrated.
- The app uses a publishable browser key through its Supabase client; no service-role key is used in browser code. The local profile is not equivalent to an anonymous account or a privacy guarantee.
- Private Realtime authorization is not set up in the inspected client flow. Do not publish typing or participant metadata to a public channel. No secrets or local environment values were included in this report.

### 7. Backend, infrastructure, scale
- A dedicated free-tier Supabase project exists, with two migrations applied: initial schema and matching/Realtime foundation. The connected project health response listed services as active/healthy overall, but the Realtime detail snapshot included `db_connected:false`, `replication_connected:false`, and no connected cluster. This must be resolved and then tested end-to-end before claiming live Realtime.
- A table-count query returned zero rows for profiles, chat sessions, messages, reports and match queue at that query time. This is a snapshot, not an ongoing metric or a claim that no later data exists.
- A Vercel project search for “fanger” returned no projects. No production deployment, domain, load test, autoscaling assessment, observability setup, or disaster-recovery exercise was verified.
- No capacity, latency, availability, or scale claims are supported by current test evidence.

### 8. Monetization and ads
- No ad integration, ad script, analytics SDK, purchase flow, or paid infrastructure activation was made. The product copy says conversations are not used for ads; keep private conversations ad-free as directed. No revenue or ad metrics are available.

## Verification performed after these edits

- `npm run build` — **passed** (Vite 8.4.2; production bundle built).
- `npm test` — **passed: 6 Playwright tests**, including onboarding/local profile, local chat demo, cloud-auth fallback, owner-console safety, mobile viewport, and the 1,000-character composer regression.
- `npm audit` — **0 vulnerabilities reported** (0 info, low, moderate, high, critical).
- Targeted search — no remaining `maxLength={500}`, `{text.length}/500`, `FANJA`, or `FANJER` strings in `src`, `index.html`, `public`, or tests.
- No deployment, paid service, remote Auth setting, Realtime policy, or advertisement configuration was changed.

These checks verify the local project state only. They do not validate production deployment, real authentication, live messaging, Realtime authorization, abuse resistance, or mobile-device PWA installation.

## Status lists

### Verified
- FANGER wordmark and browser-facing title/metadata/manifest branding are updated.
- Chelsea-blue/cyan theme code changes and focus indicator are present.
- Composer no longer has a 500-character limit/count; 1,000 characters fit in the local composer; schema retains its 2,000-character check.
- Build passes, all six browser tests pass, and npm audit reports zero vulnerabilities.
- App labels simulated chat/preview; cloud-auth fallback and owner-console absence are covered by tests.
- No ads, deployment, or paid-resource activation occurred.

### Implemented but under-tested
- Visual palette refresh and focus styling: no comprehensive contrast/WCAG or assistive-technology audit.
- Responsive layout: one mobile-size smoke flow, not multi-device/browser validation.
- PWA manifest/service-worker shell: no actual device install, offline, or upgrade test.
- Local identity editing/deletion and profile cloud adapter: only the unavailable-auth fallback is exercised; cloud success is not.
- 2,000-character input aligns with schema but live server send and database rejection paths are not wired/tested.

### Incomplete or incorrect for a live product
- UI does not use the backend matching RPCs, message tables, or Realtime publication.
- Anonymous Auth is disabled; project Realtime database/replication health details were disconnected at the observed check.
- Typing state, animated dots, throttling, expiry, disconnect/reconnect cleanup, and event privacy have no production implementation.
- 90-second reconnection is visual simulation; it does not reconnect to a server.
- Report/block actions do not reach a live moderation system; no tested rate limits, spam/abuse controls, or staffed safety operations.
- Expiry columns are not a retention policy until an approved purge schedule is actually running.
- No age/minimum-use policy, owner MFA/recovery, operational dashboard, production observability, load tests, or disaster-recovery verification.

### Not implemented
- Live user-to-user matching and chat delivery.
- Existing client WebSocket chat connection (none found in the inspected application) and real-time typing indicator.
- Durable cross-device identity/account recovery.
- Deployed production environment/custom domain.
- Ads or monetization integrations.

## Prioritized next actions

1. **Authorize and configure identity intentionally:** decide the acceptable identity model and whether to enable anonymous Auth in the dedicated project; then exercise signup/profile/delete with correct cleanup and recovery expectations. Do not enable it without explicit approval.
2. **Restore and prove Realtime health:** investigate the disconnected database/replication details, establish authenticated participant-only channel authorization, and demonstrate two-session message delivery. Keep typing payload to a boolean with throttling/TTL and lifecycle cleanup only after this exists.
3. **Wire and secure chat end-to-end:** connect matching RPCs and participant-gated send/receive, align client/server payload validation, add abuse/rate controls, and test disconnect/rejoin plus 90-second behavior. Preserve the no-ads-in-private-conversations rule.
4. **Operationalize safety and retention:** define report handling/escalation and data retention, configure and verify scheduled purge only after policy approval, and test report/block/leave semantics.
5. **Complete release safeguards:** select minimum-age/jurisdiction and licensed catalogue policy, provision owner MFA/recovery and audited access, add observability/load/security testing, and separately approve any deployment. No deployment or billing change is part of this work.
6. **Run an accessibility/device pass:** keyboard and screen-reader flow, contrast audit for tiny labels and states, reduced-motion handling, and install/offline/update checks on supported mobile browsers.

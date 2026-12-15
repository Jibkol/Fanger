# FANGER verification and security audit

**Scope:** local repository, source review and non-production tests. **Decision: not ready to deploy; do not apply the interactions migration.** No database migration or production operation was performed. The user's final instruction requests an audit before new features, so a two-user preview was not built during this audit. There is no existing two-user preview route in the inspected application.

## Limits and evidence

There is no `.git` repository or baseline in this workspace, so a definitive list of *every* modified/new file relative to the original project cannot be recovered. The inventory below is the best reconstruction from actual files and the prior delivery records, not a verified diff. The connected Supabase and hosting settings were **not** inspected or changed in this audit. Source migrations are not proof of the connected schema or actual grants. PostgreSQL server, initdb, Docker and Supabase CLI were unavailable; SQL syntax, permissions and RLS were reviewed statically, not executed. No external credentials or production data were accessed. Read this as a source audit, not a penetration test or legal opinion.

## Feature status and test matrix

| Feature | Implementation status | Tests performed | Result | Remaining work |
|---|---|---|---|---|
| Production build | Locally implemented source | `npx vite build --bypass-lock --outDir /home/user/fanger-audit-output --emptyOutDir` | **TIMEOUT** at 180 seconds after 1,625 modules transformed and rendering began; process stopped | Complete final build in a healthy environment; no completed build is claimed |
| Existing and new Node unit tests | Helpers and owner API mocks | `node --test tests/*.test.js` | **18/18 PASS**: 3 merge, 3 identity, 10 owner API, 2 reaction helper. These do not exercise a real database or browser | Add and execute integration and security tests |
| Existing Playwright regression, demo UI, responsive | Existing specs; no independent two-user preview | Full suite attempted with isolated blank Supabase config on port 4189 | **TIMEOUT** after 110 seconds before any result output; test/browser/server processes stopped. No tests are reported as passed or failed | Re-run with a working browser in isolated network environment; update old assertions |
| UI compile | JSX source | GET local Vite `/src/App.jsx` | HTTP 200; transformed module served | Not proof the page renders, works or passes accessibility tests |
| Reply in demo | Local-only demo state and quote rendering | Static inspection; Playwright attempt timed out | **UNVERIFIED**; not persisted, one side only | Test swipe, click, cancel, send, jump, refresh and accessibility |
| Live reply and cross-room protection | UI and SQL coded; migration unapplied | Static inspection only | **UNVERIFIED**. Trigger intends same-room checks, not tested against RLS/races | Apply only to isolated staging after review; test two principals and refresh; no client-only claim |
| Reactions | UI, RPC/table/RLS proposed; migration unapplied | 2 pure helper tests passed | **Helpers PASS; persistence/Realtime/security NOT VERIFIED** | Two-user tests, pagination, filtered delete behavior, reconnect and failure cases |
| Reporting | Menu/form and RPC proposed; migration unapplied | Static inspection only | **NOT VERIFIED**; no moderation workflow or prohibited-rematching enforcement | Secure/RLS tests, operational review queue, abuse prevention, full safety design |
| Identity | Demo seed; 16 country labels, five unique clubs with source references | 3 helper tests passed; static schema inspection | **Partial**; real user has no country onboarding or partner country RPC. No global-coverage claim | Explicit country choice, audited dataset and optional alternatives |
| Catalogue | Existing JSON lookup; country/league stored as text | Full-record structural inventory, hashes and image pixel scan | **1,306 entries inventoried; quality failures found; 0 complete records or rights independently verified** | Correct non-clubs, blank logos, missing competitions, duplicates, source/licensing, status and stable IDs |
| Trust Centre | `/trust`, seven public draft sections; local rewrite | Static review of each section | **DRAFT, not legally approved**; route and indexing not browser-tested | Actual controller/contact, privacy flows, review and jurisdiction-dependent legal analysis |
| Server-side two-minute reconnect | Not implemented in executable migration | Source review | **NOT IMPLEMENTED/VERIFIED** | Server-authoritative liveness, grace and two-user tests |
| Consent/recovery and retention cleanup | No implemented 30-minute consent flow or verified scheduler | Source review | **NOT IMPLEMENTED/VERIFIED** | Approved design, safe scheduler, isolated deletion tests |
| Security, accessibility, mobile, performance | Partial controls and CSS | Static source audit only | **NOT VERIFIED**; no browser, screen reader, mobile, load or penetration tests completed | Run full tests on staging and real devices |

## File inventory (reconstructed, not a complete diff)

### Chat, interactions and identity
- `src/App.jsx`: local profile and chat UI; match/skip, local demo, restoration, replies, reactions and report dialog; Trust route; simulated demo response. Core changes risk production chat, so this is not an isolated preview.
- `src/lib/chatService.js`: existing match/send/history/status; reply-reference loading/sending and reaction/report service calls.
- `src/lib/chatMessages.js`: server-ID merge helper.
- `src/lib/reactionUtils.js`: reaction aggregation and selection logic.
- `src/lib/fanIdentity.js`: limited demonym/club nickname seed and fallback formatting.
- `src/styles.css`: reaction, reply, report, ending and responsive styles.
- `tests/chat-message-merge.test.js`, `tests/reaction-utils.test.js`, `tests/fan-identity.test.js`: Node unit tests.
- `tests/chat-interactions-demo.spec.js`: demo interaction test, not verified; `tests/chat-composer.spec.js` and `tests/flows.spec.js` contain previous regression coverage, including stale assertions for `Nigeria`/`Barcelona` that no longer match the source's `Nigerian`/`Culer`. They were not executed to completion.
- `supabase/migrations/20261211120000_chat_interactions.sql`: local unapplied interactions migration, reviewed below.
- `supabase/drafts/20261211100000_chat_continuity_reliability.DRAFT.sql`: explicitly non-executable continuity design draft; not reviewed as deployable and must not be applied.

### Catalogue, trust and routing
- `src/clubCatalog.js`: existing lazy catalogue mapping and added accent-insensitive search helpers. Onboarding has its own similar normalization in `App.jsx`.
- `src/clubCatalogData.json`, `src/featuredClubs.js`, `src/featuredClubsData.json`, `public/images/club-catalog/`: existing catalogue and local crest files inspected; exact prior change state cannot be established without source control.
- `src/trust/TrustCentre.jsx`, `src/trust/trust.css`: seven draft sections and styling.
- `vercel.json`: local rewrite for `/trust`; no deployment made.
- `CLUB_CATALOGUE_COVERAGE.md`, `FANGER_INTERACTIONS_DELIVERY.md`, `CHAT_CONTINUITY_DELIVERY.md`, `CHAT_CONTINUITY_AUDIT.md`: existing reports and prior test context, not evidence of current production status.
- Earlier owner work also includes `src/owner/OwnerPortal.jsx`, `src/owner/owner.css`, `src/owner/light-theme-overrides.css`, `tests/owner-api.test.js`, and `supabase/migrations/20261210180000_owner_club_goat_aggregate.sql`. Their full origin and diff cannot be verified. Neither owner migration nor interactions migration was applied in this audit.

The only deliverable deliberately created for this audit is this report. A temporary isolated Playwright config was created and removed; the build wrote only to the separate `/home/user/fanger-audit-output` scratch output. No application source was changed.

## Migration review: `20261211120000_chat_interactions.sql`

**Static review only; full SQL syntax and actual runtime compatibility are unverified.** It assumes earlier migrations, `auth.uid()`, `auth.jwt()`, Supabase roles and `supabase_realtime` publication exist. Applying to an unknown or drifted project is unsafe. `create table if not exists`/`add column if not exists` do not reconcile an incompatible pre-existing object; named policies are created without `DROP` and can fail if replayed or partially applied. Publication/ALTER privileges and deployment transaction behavior must be checked on the actual approved staging instance. Do not assume successful rerun or rollback.

### Replies
- Adds nullable UUID `reply_to_message_id`, FK to `chat_messages(id)` with `ON DELETE SET NULL`, and an index. Trigger `fanger_validate_reply` checks target message and session on insert/update using caller-visible rows. Since the previous messages select RLS is participant-limited, the intended design restricts cross-session references. Direct test of different users/conversations, RLS visibility, concurrency and referential delete is required; no proof exists yet.
- When the original is actually deleted, the FK clears the reference. The UI's `Original message unavailable` placeholder is only reachable when an ID exists but its target is absent from loaded state; once FK sets it null the quote disappears altogether. This does not meet a persistent unavailable-original indication.
- Existing message insert policy permits authenticated participants to insert directly. Subject to actual column privileges, a malicious client can supply `id`, `created_at`, and `expires_at`; defaults are not server-enforced. A sender can therefore manipulate timestamps/ordering and potentially extend message retention. Existing session deletion may cascade messages when it runs, but cleanup is unverified. Preserve old data while moving writes to a properly authorized server RPC or restricting column privileges and test it.
- Existing message send checks active session in RLS but takes no session lock. A concurrent report/end and send could race based on transaction visibility: a message may pass the active check while termination is in progress. Requires a controlled race test and atomic server design.

### Reactions
- Table uses PK `(message_id,user_id)` (one reaction per user/message), FKs to message, user and session, allowed emoji check, session/message index, and participant read RLS. Mutation grants for anon/authenticated are revoked and `set_fanger_reaction` is a `SECURITY DEFINER` RPC with empty `search_path` and explicit `auth.uid()`; it locks and validates an active session and verifies message/session membership. These are positive design elements, not tested guarantees.
- There is no composite FK proving `session_id` corresponds to the referenced message at the table level. The RPC checks it; privileged writers or future functions could produce inconsistent rows. Verify exact grants, `PUBLIC` and service-role paths, trigger usage, role configuration, RLS, search path and security-definer ownership in staging. No claim that one fan can or cannot manipulate another's reaction has been established by execution.
- Realtime filtered DELETE and row privacy under replica identity full are not verified. The 15-second full-query fallback is not immediate and `loadFangerReactions` has no pagination; provider row caps can silently omit reactions. Repeated full refetches per event/participant are a scaling concern.

### Reports
- Adds nullable `reported_user_id` and `submit_fanger_report` RPC. It determines the other participant from a locked session, checks an existing report by this reporter/session, inserts a report, then marks an active conversation `reported`. The existing table check does not support hate speech: the RPC stores category `harassment` with a text prefix. This loses structured distinction and can truncate explanations. Existing historical rows have no backfill of reported user.
- The session lock serializes duplicate RPC submissions for that room, but this is not a database unique constraint. Abuse/rate limits across many rooms or identities, false reports, enforcement after a reported conversation, safety overrides, and prohibited rematching are absent. The RPC checks `status='active'` but not `expires_at`; stale active rows may be reportable. There is no human moderation queue, notification or audited moderation operation.
- The migration removes the direct insert policy and adds `safety_reports_moderation_read` for `owner`/`moderator` plus JWT `aal2`; it does not grant analyst access. Exact role grants, AAL claims, policy composition, service-role bypass and separate backend owner access were not tested. RLS policies are permissive ORs, so any other pre-existing policy could widen access. A status `reported` and a row in reports are not proof that a moderator reviewed it.
- The currently applied/older policy in source allows a participant to create a report with no session and without this migration's checks. Whether that policy exists in the connected project is unknown. This audit does not verify the security of either deployed state.

### Rollback and retention

There is no down migration. Before an approved staging application, inventory policies/grants/publication membership, protect and back up required data under an approved retention plan, and design a tested, versioned rollback. Consider lost reply references and reactions when dropping columns/tables, report evidence retention, any new writes and Realtime subscriptions, and avoid blindly removing a publication member or reinstating a weaker direct report policy. Rollback may require frontend rollback and explicit permission repair; it is not safe to prescribe destructive SQL without knowing actual state. No rollback was executed.

## Security findings and newly discovered bugs

Severity is a source-based risk estimate, not proof of exploitability or deployed exposure.

| Severity | Finding | Evidence / impact |
|---|---|---|
| High | Messages may accept client-chosen timestamps and expiry | Initial schema defaults plus direct insert policy (`20261210162026_initial_fanger_schema.sql:32–38,95–101`); actual column grants not checked. Ordering, deletion promises and metadata integrity at risk. |
| High | Reporting does not prevent unsafe rematching or create moderation workflow | `submit_fanger_report` only updates status; old `start_fanger_match` has no report/block exclusion. Reported users can potentially be matched again; not tested. |
| High | No verified server-controlled reconnection, unique active room, idempotent delivery, or scheduled deletion | Existing queue/RPC and direct insert in original migrations and `chatService.js`; continuity draft not applied. Reliability and privacy acceptance conditions unmet. |
| Medium | Message send versus end/report race | Session status checked by normal insert RLS without locking; report locks session independently. Race not executed. |
| Medium | A network error can be misreported as definitive non-send | `sendFangerMessage` maps returned Supabase errors to `send_failed`; `App.jsx:506` says “Message not sent” except thrown network errors. An ambiguous committed write may be retried as a duplicate. |
| Medium | Report failure appears outside modal | `App.jsx:518–521,568`: `setMatchFeedback` renders behind the active modal, so a failure may be hard to see or act on. |
| Medium | Reporting spam and privileged access controls not fully established | No report rate limits/moderation actions; AAL2 policy not tested against real grants or other policies. |
| Medium | Reply control depends on reaction fetch | `App.jsx:301–303,372–381`; a reaction-table failure hides working reply capability even if message reply column exists. |
| Medium | Retention/source policy wording overstates metadata certainty | `TrustCentre.jsx:9` calls message timestamps server timestamps though DB default alone does not prevent client-provided values if granted; on-device error path can say “not sent” when unknown. Correct after validating actual grants and enforcing metadata. |
| Medium | Catalogue contains non-clubs and blank images | `club-730` La Liga, `club-731` La Liga 2, `club-823` 2. Liga, `club-913` 1. Lig, `club-1215` Erovnuli Liga and others are competition-like records selectable as clubs; 18 crest assets are solid white. |
| Low/Medium | Accessibility gaps | Report modal has initial autofocus/Escape but no focus trap/return focus. Message swipe has no visual progress, swipe cancellation or selection safeguards; no tested reduced-motion behavior for smooth `scrollIntoView`. Mobile tests did not complete. |
| Low/Medium | Quote navigation is silent when target missing | `App.jsx:547`: optional chaining yields no feedback/attempt to load. DB `ON DELETE SET NULL` removes quote. |
| Low/Medium | Pre-existing test assertions now conflict with UI | `flows.spec.js` and `chat-composer.spec.js` assert “Nigeria” and “Barcelona”, whereas the demo source shows “Nigerian” and “Culer”; actual test failures not observed because suite timed out. |

## Catalogue structural checks

Executed against all 1,306 JSON rows and local crest paths:
- 1,306 have string ID, name, source name, country, tier, crest and source; no duplicate ID or exact case-insensitive `(country,name)` or `(country,sourceName)` groups. This does not rule out equivalent/alias duplicates.
- **1,056/1,306 have empty competition**, 1,294 have no aliases. Every row lacks explicit `sport`, separately verified official name, active/inactive status, verification date, nickname and alternatives. League correctness and country associations were **not independently verified**. 108 country labels and 121 country/competition combinations include blank competitions.
- All 1,306 local crest paths exist. **18 local crest files render as a single opaque white color** and cannot serve as visible authentic crests. Five same-file-hash groups represent 17 rows; examples include `FC United of Manchester`/`United of Manchester` (possible duplicate) and 1. Lig/1st Lig (competition duplicates). Exact image identity does not alone prove entity duplication.
- Source hosts: 1,056 GitHub repository links, 246 FootyLogos pages and four other pages. URL presence is not independent proof of authenticity, up-to-date league/country association or permission. **0 logo usage rights independently verified**. No claim of 1,306 verified clubs.
- Country seed has 16 country keys and two accepted Argentina labels, not an international dataset. Five unique clubs have source references; Arsenal and Inter display forms may have multiple language/context variants and are not proof of universal fan preference. No production country field or RPC disclosure exists. Unknown country uses its literal label; unknown club uses `<club> supporter`.

## Trust Centre: section-by-section review

All seven sections require legal and operator review before public deployment. They are draft-labelled and do not establish compliance.

1. **Privacy:** accurately warns messages are stored and lack of confirmed deletion, but “server timestamps” is not fully enforceable under the existing source policy; missing exact legal bases, verified controller/contact, processing/retention of IPs/logs, hosting regions, actual subprocessors, rights procedure, match recipient details and child safeguards.
2. **Cookies:** correctly distinguishes localStorage from cookies and identifies owner cookie in source. Actual hosting, edge, Supabase and third-party cookies/logs not audited; anonymous identity storage may contain tokens and its exact keys/durations need confirmation. The decision not to show a nonessential consent manager is based only on source inspection and may be wrong for actual deployment-level technologies.
3. **Terms:** explicit placeholders, incomplete enforceable terms, governing law, service scope, remedy/complaints, liability and age rules; must not be presented as final.
4. **Community guidelines:** reasonable basic draft, but enforcement, appeals, safeguarding, user reporting and applicable age guidance are unresolved.
5. **Safety/reporting:** acknowledges lack of review guarantees and future migration. It describes a proposed AAL2 policy, not tested operational controls; no workflow or timing is verified. A real chat currently displays report UI even when RPC is unavailable.
6. **Retention/deletion:** timestamps are not proven deletion; text correctly warns. Must add actual cleanup, backups, logs, profile/auth-user retention and verified rights process; `created_at`/`expires_at` may be client-supplied depending on grants.
7. **Advertising/services:** no source AdSense script identified; actual network/deployment not audited. Future consent choices, data transfers, eligibility and provider contracts require review before any advertising.

No external-policy content was copied, and no conclusion on Nigeria, GDPR, UK or other compliance is made by this audit.

## Recommended next order

1. Fix build and isolated browser-test environment; establish a version-controlled baseline and safe test database. Remove inaccurate claims while preserving production data.
2. Resolve server-owned message metadata/idempotency, send/end locking, participant/room concurrency, interruption/recovery and retention. Design reviewed, backward-compatible migrations.
3. Review interactions migration against actual schema, address structured report categories, anti-abuse/rematching, RLS/grants, composite consistency and rollback. Run isolated multi-user database, race and safety tests before seeking approval to apply anywhere.
4. Fix report error visibility, reply swipe feedback and touch/keyboard/focus/reduced-motion behavior. Build the requested isolated two-user simulation only after this audit if instructed; test real two-user behavior separately.
5. Clean catalogue non-clubs, blank assets and duplicates; independently verify associations and rights. Complete explicit country selection only with approved product/identity requirements.
6. Complete privacy practices, legal/operator review and rights process; perform mobile, accessibility, security, end-to-end and cost-controlled performance testing.

## External actions

No deployment, connected migration, production write or cleanup, purchase, external-account/configuration change, or secret disclosure. No claims about connected schema or live production behavior are made.

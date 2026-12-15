# FANGER core test matrix — current batch

Statuses are case-specific. A local helper or a read-only catalog query is not proof of application behavior. No secret or private message evidence is stored here.

| Area | Scenario and evidence | Environment | Result |
|---|---|---|---|
| Local regression | `node --test tests/*.test.js`: 59 cases | Node; static, helper, mock and DEV-only simulations | **Passed 59, failed 0** |
| Build | Vite production build with cloud variables blank, output under `/tmp` | Local | **Passed** |
| Ordering | Different timestamp offsets, equal instants and microseconds | Node helper tests | **Passed locally** |
| History paging | Multi-page, optional reply fallback, repeated cursor and invalid cursor | Node with mocked page fetcher | **Passed locally**; actual PostgREST not tested |
| Cross-room guard | Switching room, unmount and empty current room | Node helper test | **Passed locally**; UI integration not verified |
| SQL and release gate | static migration checker `--require-ready` exits 2 due to `UNVERIFIED` candidate | Local static | **Blocked intentionally**; not SQL execution |
| Staging identity and ledger | known staging project listed, ledger empty | Supabase connector, read-only | **Passed** as observation; no write approval inferred |
| Staging database catalog | PostgreSQL 17.12; chat tables/send RPC absent | Supabase PostgreSQL, read-only query | **Passed** as catalog observation only |
| Staging schema/publication | anon/authenticated lack public-schema CREATE; publication exists but no FANGER message/reaction tables | Supabase PostgreSQL, read-only query | **Passed** as catalog observation; no RLS behavior verification |
| Realtime health | healthy flag true but db_connected and replication_connected false | Supabase read-only health | **Blocked**; actual cause and delivery unknown |
| Hosting | FANGER search in personal and one listed team scope returned no project | Vercel read-only | **Blocked**; intended project still unidentified |
| Browser fixture | service-worker fixture: prior attempt and this batch’s isolated config | Local Playwright | **Failed/incomplete**: both attempts hit global timeout; no completed case |
| Valid send, duplicate/retry, unauthorized sender, direct inserts, cross-room | `tests/staging/message-rpc.spec.js` prepared | Actual Supabase staging | **Not run**; migrations absent, review/write approvals and access required |
| Two anonymous users, match, real send, realtime, refresh | `tests/staging/two-users.spec.js` prepared | Actual Supabase staging | **Not run** |
| RPC/privilege simulation | `tests/integration/idempotent-messages.mjs` 18 named checks; `disposable-schema.mjs` 16 old-draft checks | Disposable PGlite | **Not run this batch**; latter does not test current grants draft |
| Concurrent matchmaking, cancellation, disconnect/queue cleanup | Required; exact race barriers need further implementation | Real PostgreSQL/Supabase | **Not run / incomplete automation** |
| 90–120s grace, 30-minute consent, reject/expire, intentional Skip | Required; server-authoritative recovery not complete | Real PostgreSQL and two browsers | **Not run / blocked by missing implementation** |
| Report success/duplicate/races, safety and moderation review | Required | Real Supabase | **Not run** |
| Auth, RLS, inherited grants, function owner, TRUNCATE and cross-user reads/writes | Required | Real PostgreSQL/Supabase | **Not run** |
| Owner access and metrics | 13 local mock-oriented owner tests included within the 59; actual Auth/AAL2/role and metrics not tested | Local mock vs actual Supabase | **Local mock tests passed; actual not run** |
| PWA installation, mobile devices, two-browser delivery, realistic load, production smoke | Required | Real target browser/environment | **Not run** |

At least 37 explicitly named/prepared test cases are not completed (18 + 16 PGlite, 2 staging Playwright, 1 timed-out browser case). Additional unautomated acceptance cases are not counted. The 59 Node tests include mocks and four explicitly simulated preview cases; do not add those counts together as independent passes. No actual RPC/RLS/Realtime scenario has passed, and no demonstrated capacity is claimed.

## External-blocker task — current evidence

- `node --test tests/*.test.js`: 59 passed, 0 failed (local helpers/static/mocks; not a database test). Cloud-disabled build passed.
- `node tests/browser-local/service-worker.mjs`: **one local Chromium pass**, followed by **one failed repeat** due to Chromium launch timeout; D-Bus errors were logged but root cause not confirmed. This is flaky, not PWA installation evidence. The separate Playwright-runner attempts also timed out.
- Read-only staging project/ledger/catalog: PostgreSQL 17.12 reachable, public tables zero, RPC absent; no actual RPC/RLS or two-browser behavioral test.
- The report duplicate-submit guard uses the locally tested single-flight helper, but no React/browser/real report race was executed.
- No staging migration, write, Auth user, backup, restore, deployment or production query occurred.

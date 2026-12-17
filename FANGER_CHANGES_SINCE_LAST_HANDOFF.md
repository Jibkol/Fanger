## 2026-12-16 (later) — "Country unavailable" fix, supporter names, owner dashboard copy

- **Country fix (root cause)**: `profiles` never stored country and `get_fanger_match_partner`
  never returned it — the chat header could only ever show "Country unavailable".
  `supabase/migrations/20261216120000_partner_country_identity.sql` adds `profiles.country` +
  `profiles.country_identity` and replaces the RPC to return both. **Applied live to staging
  (osbybpdzrvgzxzfvubad)**; apply to production (ikpgzbvrjgwztzokwzui) on promote.
  `saveProfileToCloud` now saves both fields (graceful fallback on older schemas); one-time
  client resync (`fanger-country-synced-v1`) backfills existing profiles on next app open.
  Display chain (`src/App.jsx` + `countryFromName()` in `fanIdentity.js`): region code →
  country name (flag via Intl display-name reverse map, UK nations → 🇬🇧) → "Global fan"
  (never "Country unavailable").
- **User-directed supporter names**: Chelsea "Blue" → **"World Champions"**; Arsenal "Gooner" →
  **"Gunners"** (`src/lib/fanIdentity.js`; overrides the sourced-nickname convention).
  Test updated accordingly (`tests/location-country.test.js`).
- **Owner dashboard**: removed the "No source, no number." / "No source timestamp" placeholder
  copy (`src/owner/OwnerPortal.jsx` → "across the live data source." / "Awaiting first update").
- **Engine robustness**: `useSyncExternalStore` snapshot caching (fixed an infinite render loop);
  name→code map built from `DEMONYMS_BY_CODE` (Node/V8 `Intl.supportedValuesOf('region')` throws).
- Tests now **160/160** (`tests/fan-identity.test.js` added). QA script asserts the country
  fallback + flag and that "Country unavailable" never appears.

---

## 2026-12-16 — Chat Time Credit made OFFICIAL (in the real /chat + dashboard)

The time-credit feature is now part of the production UI, laid out exactly like the user's Litron Shield reference row (stopwatch icon · "Time Credit:" label · bold balance · [AD] Add Time pill).

**Added**
- `src/timeCredit/creditStore.js` — shared balance store (localStorage `fanger-time-credit-v1`, one balance everywhere). 1h free allowance on first join; +3600s per completed ad; ticks only while a chat session is active; pauses when disconnected/offline; never resets on navigation or conversation change; fires expiry exactly once (re-armed by adding time). Display format `0h:13m:48s` (image-exact; hours never become days — 25h:30m:45s).
- `src/timeCredit/TimeCreditRow.jsx` + `TimeCreditAdModal.jsx` + `timeCredit.css` — the reference row (homepage card + compact in-chat strip) and the rewarded-ad DEMONSTRATION modal (fictional MatchDay Coffee; "no real ad network… no revenue"; claim = exactly +1h; close early = no time).
- Chat (`src/App.jsx`): strip sits directly under `partner-bar` (profile pic + nickname); low-time states (≤5 min amber, ≤1 min red); at zero the chat auto-terminates (`endFangerMatch`) with a polite "Chat time expired" card + Add Time action.
- Dashboard (`src/dashboard/Dashboard.jsx`): the card sits right under the identity block (`dash-tc-slot`), NOT under the group-chat card.

**Removed (prototype + placeholders)**
- `/time-credit-prototype` route + `TimeCreditPrototype.jsx` + `dash-proto-strip` "PROTOTYPE" entry + its CSS; nav test removed.
- Chat placeholder texts: `sample-label` chip ("FAN / NO ACTIVE MATCH") and `sample-disclaimer` ("No conversation is connected…") + their CSS.
- Prototype testing controls are gone entirely (production UI per user instruction).

**Tests**: `tests/time-credit-engine.test.js` (7 tests: format, tick/pause, +1h, expiry-once, persistence, accumulation). Suite now 161/161. Interactive QA rewritten in `scripts/preview/time-credit-test.mjs` (8 checks, Supabase-REST mock harness) — all passing.

**Note**: kept FANGER navy for the Add Time pill instead of the reference's magenta (earlier instruction: do not copy Litron's colours/branding). Say the word to switch it.

---

# FANGER — WHAT CHANGED SINCE THE LAST HANDOFF (2026-12-16)

Agent brief: everything below changed **after** `FANGER_AGENT_HANDOFF_PROMPT.md` was written. Read that file first for the standing task, then this document for the delta. The source zip `FANGER_update_2026-12-16.zip` contains the complete, tested application including these changes.

## 1. Owner portal: one-time setup — the account problem is FIXED

**Why it was broken (root causes, all now fixed):**
1. Vercel env vars `SUPABASE_SERVICE_ROLE_KEY` and `OWNER_SESSION_ENCRYPTION_KEY` did not exist → every owner API call returned `owner_auth_not_configured`.
2. Tables `owner_roles` and `owner_audit_log` did not exist in the staging database.
3. There was **no account-setup path at all** ("manually provisioned… no public owner registration") — nobody could ever create an owner account.
4. First-run sign-in hard-required an enrolled TOTP authenticator, which a new owner cannot have.

**What the code does now:**
- `POST /api/owner/setup` (`api/owner/[...path].js`): **one-time, self-service owner creation.** No email or credential is hardcoded anywhere in the product. The first account created becomes the owner account; the route then closes itself forever (403 `setup_closed`). Validates email, requires a 12+ character password, creates the Supabase Auth user + `owner_roles` row, writes `owner_setup` to the audit log, and issues the sealed session cookie. Includes a race guard (if two setups collide, the loser is rolled back) and full rollback on any failure.
- `GET /api/owner/session`: returns `{ setup_required: true }` to fresh visitors while no owner exists, so the portal opens the setup form instead of a dead sign-in form.
- **MFA is now enforced the moment a verified authenticator exists**, and only then. A first-run owner signs in with the strong password alone; later, if they enrol a TOTP factor, the existing challenge/verify flow takes over automatically. (The verified-factor requirement and the `mfa_required` cookie flow are unchanged.)
- `src/owner/OwnerPortal.jsx`: AuthGate gained the **setup form** (email, password, confirm password) with one-time copy; sign-in copy updated ("created during first-time setup"); settings-page copy updated. Error mapping covers `setup_closed`, `email_in_use`, `weak_password`, `invalid_email`.

**Live proof (ran against the real staging database, 2026-12-16):**
`session → setup_required` ✓ · `setup → authenticated + cookie` ✓ · `session → authenticated` ✓ · `overview → partial_data with measured metrics (registered_fans=7)` ✓ · `second setup → 403 setup_closed` ✓ · `login → authenticated` ✓ · `wrong password → 401` ✓ · test owner then deleted, so **first-run setup is open for you**.

**Tests:** `tests/owner-api.test.js` +4 tests (150 → **154, all green**). Production build green.

## 2. Ops changes already applied (nothing to re-do)

- Vercel project `fanger-staging` env vars created for production/preview/development: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_SESSION_ENCRYPTION_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (production target previously had **zero** env vars).
- Staging Supabase `osbybpdzrvgzxzfvubad`: tables `owner_roles` + `owner_audit_log` created (RLS enabled, no client policies).
- Production deployment rebuilt and promoted: `https://fanger-staging.vercel.app` now serves the current app with the owner API live. (The old production build predates the owner API entirely.)

## 3. Chat UI — WhatsApp/Telegram-style message bubbles

- Time + double tick (✓✓) sit **inside** every message bubble, bottom-right (`.message-bubble-meta`). Double tick is compact; accessible text "Saved · delivery unconfirmed".
- Tapping a bubble shows the **React chip only** — the Reply button was removed from the UI entirely. Reaction badges render on the bubble (like WhatsApp/Telegram), never underneath.
- Reply is a **swipe gesture**, with the in-product hint: *"Be kind. Swipe a message to reply."*
- Files: `src/App.jsx`, `src/styles.css`.

## 4. Interactive prototype (`prototype.html`, root of the zip)

Standalone, clearly labelled **PROTOTYPE · SIMULATED**: you are a 🇳🇬 Nigerian Man City supporter chatting with 5 fans in 5 countries supporting 5 clubs (England·Arsenal·"Gooner", Spain·Real Madrid·"Madridista", Germany·Borussia Dortmund·"Borussia Dortmund fan", Italy·Inter·"Nerazzurro", Brazil·Flamengo·"Flamengo fan" — sourced nicknames only, the two fallbacks are plain "<Club> fan"). Send → simulated reply with typing dots; tap → React picker → badges; swipe → reply strip; tabs switch partners. Verified on iPhone-sized touch viewport.

## 5. Standing constraints — do NOT break these

- Retention "chatend": conversation wiped when the 30-minute recovery window closes at chat end; 24-hour expiry backstop; reports kept 90 days.
- Fan counts: anonymous aggregate club+country only, once per device, running number, cells under 5 never shown. No identity storage.
- Chats must NEVER be used to train AI models. E2EE is deliberately NOT implemented (it would break Report/moderation and 30-minute recovery) — say so honestly, as the Trust Centre does.
- No fake messages/fixtures in product code. Mock data only inside test/screenshot scripts, labelled as sample.
- Supporter nicknames: only sourced nicknames; otherwise plain "<Club> fan". Never invent one.
- Mobile: everything fits 100% viewport without scrolling (chat screen); PC can be large with side navigation.
- Real fixtures: the 24 configured clubs only.

## 6. How to deploy this zip

1. Push the zip contents to the GitHub repo `Jibkol/Fanger` (e.g. the `zip-update` branch, or `main`). Vercel auto-builds the `fanger-staging` project.
2. Open `https://fanger-staging.vercel.app/owner-portal` → the **one-time setup** form appears (it is shown only while no owner account exists) → enter your email + a password of 12+ characters → you are signed in as the owner. That is the only time the form is ever offered.
3. No secrets belong in the repo. All required Vercel env vars are already configured (names in section 2).

## 7. How to verify after deploy

- `/owner-portal` shows the setup form on a fresh browser → create the account → dashboard opens with **measured** database metrics (registered fans, active chat sessions) and honest "not connected" panels for everything else.
- Signing out and back in shows the normal sign-in form; a second setup attempt at `/api/owner/setup` returns `403 setup_closed`.
- `node --test tests/*.test.js` → 154/154. `npm run build` → green.

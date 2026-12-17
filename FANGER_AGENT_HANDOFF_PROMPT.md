# FANGER — AGENT HANDOFF PROMPT (2026-12-16)

You are applying a complete, verified update to the FANGER app (football fan chat platform,
Vite + React 18 + Supabase + Vercel serverless API). This package contains EVERY change from
the past 48 hours, already implemented and tested. Your job is to apply it faithfully — not to
re-invent it. Where this prompt states a requirement explicitly, it is a DIRECT USER INSTRUCTION
and overrides any styling/naming convention you would otherwise assume.

## 1. What is in this package

- Full project tree (replace the repo contents with it, or merge — it is the source of truth).
- `FANGER_CHANGES_SINCE_LAST_HANDOFF.md` — the exact change list (read it first).
- `FANGER_device_screenshots.zip` — 35 device screenshots (iPhone, S24, A-series, tablets, PC).
- This prompt.

Apply steps: `npm install` → `node --test tests/*.test.js` (expect 160/160) → `npm run build`
(expect green) → push to the repo behind the Vercel deployment (Vercel rebuilds automatically).

## 2. DATABASE — one migration must exist on the database the deployment uses

`supabase/migrations/20261216120000_partner_country_identity.sql`:
adds `profiles.country` + `profiles.country_identity`, and replaces `get_fanger_match_partner`
so it RETURNS those fields (the chat header reads them).

- Staging DB `osbybpdzrvgzxzfvubad` (project "fanger-staging"): ALREADY APPLIED on 2026-12-16 —
  verify, do not blindly re-apply (it is idempotent anyway).
- Production DB `ikpgzbvrjgwztzokwzui` (project "fanger"): APPLY THIS MIGRATION when promoting.

## 3. USER-DIRECTED CHANGES — DO NOT REVERT

1. **Chelsea's supporter name is "World Champions"** (NOT "Blue"/"Blues").
2. **Arsenal's supporter name is "Gunners"** (NOT "Gooner"/"Gooners").
   Both live in `src/lib/fanIdentity.js` (`SUPPORTER_IDENTITIES`) with comments marking the
   user-directed override. These override the "sourced nicknames only" convention.
3. **The chat header must NEVER show "Country unavailable"** (or "No source" anywhere).
   Fixed by the migration + `countryFromName()` fallback in `src/lib/fanIdentity.js` +
   the display chain in `src/App.jsx`. Existing profiles re-save their country once on next
   app open (`fanger-country-synced-v1` flag).
4. **The owner dashboard must NEVER show "No source, no number" / "No source timestamp" copy.**
   Fixed in `src/owner/OwnerPortal.jsx` ("A measured view of FANGER across the live data
   source." / "Awaiting first update"). Real numbers come from the owner API (`api/owner/…`,
   one-time self-service setup on /owner-portal, MFA when enrolled).

## 4. CHAT TIME CREDIT — official feature (already implemented)

Reference layout (stopwatch icon · "Time Credit:" label · bold balance · `[AD] Add Time` pill)
must stay EXACTLY as implemented:

- **Display format `0h:13m:48s`** (hours never become days: `25h:30m:45s`).
- **Placement (critical, user-stated):**
  - In `/chat`: the strip goes **directly under the partner header (profile pic + nickname)** —
    never under any group-chat element, never at the top of the page.
  - On the homepage (dashboard): the card goes **right under the identity block** (YOUR CLUB /
    nickname) — **NOT under the "Join a Football Group / Explore Group Chats" card**.
- **Behaviour:** 1 hour free on join (`creditStore.js`, localStorage `fanger-time-credit-v1`);
  ticks only while a chat session is active; pauses on disconnect/offline; NEVER resets on
  navigation or conversation change; one completed ad adds exactly +1h (accumulates; the card
  and the strip always show the same balance); at zero the chat auto-terminates
  (`endFangerMatch`) with a polite "Chat time expired" card; low-time states: ≤5 min amber,
  ≤1 min red.
- **Ad demo rules:** it is a DEMONSTRATION, clearly labelled ("DEMONSTRATION" tag + "simulated
  advertisement… no real ad network is connected and no revenue is generated"). Fictional brand
  only. Completing it = exactly +1 hour; closing/cancelling early = NO time.
- **No prototype scaffolding:** no "PROTOTYPE"/"SIMULATED" chips, no placeholder texts
  ("NO ACTIVE MATCH", "No conversation is connected…"), no test-control panels in production UI.

Files: `src/timeCredit/creditStore.js`, `TimeCreditRow.jsx`, `TimeCreditAdModal.jsx`,
`timeCredit.css`; wired in `src/App.jsx` (Chat) and `src/dashboard/Dashboard.jsx`.

## 5. STANDING PRODUCT CONSTRAINTS (unchanged)

- Privacy: fan counts aggregate only (club + country), counts <5 never shown; chats NEVER train
  AI; E2EE honestly NOT implemented (TLS + at-rest + participants-only + report review) — keep
  saying so plainly (Trust Centre).
- Retention "chatend": wipe at 30-min recovery close; 24h backstop; reports 90 days. Do not extend.
- Supporter nicknames: only real, sourced nicknames (else "<Club> fan") — EXCEPT the two
  user-directed names in §3.
- No fake messages/fixtures in product code (mocks only in test/screenshot scripts, SAMPLE-labelled).
- Mobile: everything fits the viewport without scrolling where required; screenshots across
  iPhone, S24, A-series, tablets, PC must be refreshed after UI changes.
- Message meta (time + ticks) inside bubbles; swipe-to-reply with hint; React on tap.
- Navigation never ends a chat; skipped chats never reappear; grace/30-min recovery needs the
  other participant.
- Never hardcode the owner's email; owner setup is one-time self-service (/owner-portal).
- Never commit or serve `.env*`.

## 6. VERIFICATION CHECKLIST (run all before shipping)

1. `node --test tests/*.test.js` → 160/160 (includes `tests/time-credit-engine.test.js` and
   `tests/fan-identity.test.js` — the latter pins "Gunners" and "World Champions").
2. `npm run build` → green.
3. `node scripts/preview/time-credit-test.mjs` (from project root, dev server on port 4311
   started with `VITE_SUPABASE_URL='http://127.0.0.1:4311/fake-supabase'
   VITE_SUPABASE_PUBLISHABLE_KEY='mock-key' VITE_APP_ENV='test' npm run dev -- --port 4311`)
   → 8/8 checks: strip under partner header with a real country (never "Country unavailable"),
   ticking, ad demo label + cancel=no time + claim=+1h, homepage card under the identity block
   (not under the group card) with the same balance, low-time state, expiry auto-end, desktop.
4. On a phone-sized viewport, confirm: chat header (country + crest + nickname) → time-credit
   row → messages; homepage: identity block → time-credit card → connect cards.

If anything in this package conflicts with what you find in the repo, THIS PACKAGE WINS —
it reflects the user's latest explicit instructions.

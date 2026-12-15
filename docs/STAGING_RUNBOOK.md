# FANGER staging runbook (anonymous-only)

Staging Supabase project: osbybpdzrvgzxzfvubad ("fanger-staging"). Production: do not touch without approval.
The other project "fanger" (ikpg...) is NOT staging and was not modified.

## Real two-browser test (must be run where the browsers can reach Supabase)
1. Supabase dashboard > Authentication > Sign In / Providers: "Allow anonymous sign-ins" ON.
2. Put the staging URL and publishable (anon) key in your shell (never a secret/service key):
   export FANGER_STAGING_REF=osbybpdzrvgzxzfvubad FANGER_STAGING_ACK=ISOLATED_STAGING_ONLY FANGER_STAGING_BROWSER_WRITES=YES
   export VITE_SUPABASE_URL=https://osbybpdzrvgzxzfvubad.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
3. npm install && npx playwright install chromium
4. npx playwright test -c tests/staging/playwright.config.mjs
The spec registers 3 anonymous browsers, matches A and B, exchanges messages, refreshes, and checks an outsider cannot read the room.

## Database-level test (already run, rolled back)
tests/db/staging_chat_flow.sql

# FANGER — service-worker security verification

## Scope
One security work item: local service-worker handling of private responses and legacy caches. No connected database, production deployment, real owner account or private user data used. Chromium ran against an isolated loopback HTTP fixture with a fabricated owner-session response.

## Implementation under test
`public/sw.js` has no `fetch` event handler and does not use Cache API to cache requests. During activation it deletes caches whose names start `fanger-shell-` and claims clients; it leaves other cache names intact. The worker is registered by production builds in `src/main.jsx`. This is local source; users do not receive it until an approved deployment and service-worker update.

## Results
- Chromium integration: **1 passed / 0 failed / 0 skipped** (`tests/service-worker-browser.spec.js`). The fixture seeded a legacy cache with a fabricated private response and a separate unrelated cache. After worker registration and activation, the legacy cache was removed and the unrelated cache remained. A simulated `Cache-Control: no-store, private` owner API GET returned successfully while online and was absent from Cache API; the same fetch failed offline rather than returning the seeded response or a shell fallback.
- Node service-worker mock tests: **3 passed / 0 failed / 0 skipped** (`node --test tests/service-worker.test.js`). These verify no fetch handler, cache-name filtering and skip-waiting intent in a mocked VM.
- Local Vite production-mode build: **passed**, with cloud settings deliberately empty, output to `/tmp/fanger-worker-verify`. No deployment occurred.

## Remaining limits
One Chromium browser and a test fixture do not prove behavior across Safari, Firefox, older worker versions, all cached paths, deployment upgrade timing, real owner login/logout, shared-device sessions or operating-system HTTP caches. The change removes offline shell support; that is an intentional security trade-off until a reviewed static-only offline design exists. Owner response headers and local logout/session protections are separate controls. The previous live service worker, if deployed, remains unchanged until an approved release. No overall FANGER launch-readiness or security-completion claim follows from this one test.

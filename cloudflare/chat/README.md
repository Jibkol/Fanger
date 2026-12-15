# FANGER Cloudflare chat prototype — NOT READY TO DEPLOY

This is partial staging-only code, not a production chat implementation.

- `authorize.js` authenticates against Supabase Auth and checks session participation using the user token and RLS.
- `worker.js` prototype handles server-authorized one-to-one sends through the existing staging Supabase RPC.
- `room.js` adds a non-hibernating Durable Object WebSocket protocol prototype with first-message authentication and reauthorization on each fan-out. The local worker entrypoint routes WebSocket requests to the room binding, and `wrangler.toml` declares a staging binding; neither has been deployed or tested on the real Cloudflare runtime.
- `src/lib/cloudflareChatTransport.js` contains an experimental reconnection client, not wired into the app.
- Tests are mocked. They do not establish real-world identity checks, persistence, isolation, reliability or 100k capacity.

Do not deploy this prototype as chat. It lacks production-grade WebSocket admission/routing and binding configuration, limits for unauthenticated connections, correct concurrency/ordering/backpressure and recipient delivery guarantees, reconnect/catch-up and frontend integration, refresh/token-rotation handling, robust rate limiting and abuse controls, secure fixture group integration, operational monitoring and load testing. Cloudflare account access remains unavailable from this environment. Durable Object non-hibernating sockets incur duration usage and may be unsuitable for scale; establish a measured cost before use. Supabase staging currently lacks matchmaking, working confirmed independent users, and verified Realtime.

Commands: `node --test tests/cloudflare-chat-*.test.js` passed 12 local tests; `node --test --test-concurrency=1 tests/*.test.js` passed 139 local tests; cloud-disabled Vite build passed. No Cloudflare deployment or production database changes performed. Never store credentials or user message contents in logs.

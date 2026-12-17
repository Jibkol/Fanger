// Live integration proof for the one-time owner setup flow.
// Runs the REAL /api/owner handler against the REAL staging Supabase project,
// then removes the test owner again so first-run setup stays open for the user.
// Usage: SUPABASE_URL=... SUPABASE_PUBLISHABLE_KEY=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/owner-live-e2e.mjs
import assert from 'node:assert/strict';
import handler from '../api/owner/[...path].js';

const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_SERVICE_ROLE_KEY env');
  process.exit(2);
}
process.env.OWNER_SESSION_ENCRYPTION_KEY = process.env.OWNER_SESSION_ENCRYPTION_KEY || 'aa'.repeat(32);
delete process.env.PUBLIC_APP_ORIGIN;

const EMAIL = `owner-e2e-${Date.now()}@example.test`;
const PASSWORD = 'e2e-strong-password-12345';

function mockResponse() {
  return { statusCode: 0, headers: {}, body: '', setHeader(n, v) { this.headers[n.toLowerCase()] = v; }, end(v = '') { this.body = v; } };
}
async function invoke(url, method = 'GET', body) {
  const headers = { host: 'owner.test', 'x-forwarded-proto': 'https', ...(method !== 'GET' ? { origin: 'https://owner.test' } : {}) };
  const res = mockResponse();
  await handler({ url, method, headers, body, async *[Symbol.asyncIterator]() {} }, res);
  return res;
}
const cookieOf = res => String(res.headers['set-cookie'] || '').split(';')[0];

// 1. Fresh visitor sees the one-time setup offer.
let res = await invoke('/api/owner/session');
assert.equal(res.statusCode, 200);
assert.deepEqual(JSON.parse(res.body), { setup_required: true });
console.log('PASS session → setup_required');

// 2. First-run setup creates the owner and signs in.
res = await invoke('/api/owner/setup', 'POST', { email: EMAIL, password: PASSWORD });
assert.equal(res.statusCode, 200, `setup failed: ${res.statusCode} ${res.body}`);
assert.equal(JSON.parse(res.body).authenticated, true);
const sessionCookie = cookieOf(res);
assert.match(sessionCookie, /fanger_owner=/);
console.log('PASS setup → authenticated + session cookie');

// 3. Session verifies the new owner.
const res2 = mockResponse();
await handler({ url: '/api/owner/session', method: 'GET', headers: { host: 'owner.test', 'x-forwarded-proto': 'https', cookie: sessionCookie }, async *[Symbol.asyncIterator]() {} }, res2);
assert.equal(res2.statusCode, 200);
assert.equal(JSON.parse(res2.body).authenticated, true);
console.log('PASS session → authenticated');

// 4. Overview returns measured database metrics for the signed-in owner.
const res3 = mockResponse();
await handler({ url: '/api/owner/overview?from=2026-12-01T00:00:00.000Z&to=2026-12-17T00:00:00.000Z', method: 'GET', headers: { host: 'owner.test', 'x-forwarded-proto': 'https', cookie: sessionCookie }, async *[Symbol.asyncIterator]() {} }, res3);
assert.equal(res3.statusCode, 200, `overview failed: ${res3.statusCode} ${res3.body}`);
const overview = JSON.parse(res3.body);
assert.equal(overview.status, 'partial_data');
assert.equal(overview.metrics.registered_fans.status, 'measured');
assert.equal(overview.metrics.active_chat_sessions.status, 'measured');
console.log(`PASS overview → measured: registered_fans=${overview.metrics.registered_fans.value} active_chats=${overview.metrics.active_chat_sessions.value}`);

// 5. The setup route closes itself forever after the first account.
res = await invoke('/api/owner/setup', 'POST', { email: 'late@example.test', password: 'another-strong-password' });
assert.equal(res.statusCode, 403);
assert.equal(JSON.parse(res.body).error, 'setup_closed');
console.log('PASS second setup → setup_closed (one-time only)');

// 6. Password sign-in works with no authenticator enrolled (MFA enforced once enrolled).
res = await invoke('/api/owner/login', 'POST', { email: EMAIL, password: PASSWORD });
assert.equal(res.statusCode, 200, `login failed: ${res.statusCode} ${res.body}`);
assert.equal(JSON.parse(res.body).authenticated, true);
console.log('PASS login → authenticated (password-only until MFA enrolled)');

// 7. Wrong password is denied.
res = await invoke('/api/owner/login', 'POST', { email: EMAIL, password: 'wrong-password-12345' });
assert.equal(res.statusCode, 401);
console.log('PASS wrong password → 401');

// 8. Cleanup: remove the test owner so the real first-run setup stays open.
const serviceHeaders = { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
const users = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?page=1&per_page=200`, { headers: serviceHeaders }).then(r => r.json());
const user = (users.users || []).find(u => u.email === EMAIL);
assert.ok(user, 'test user exists');
await fetch(`${SUPABASE_URL}/rest/v1/owner_roles?user_id=eq.${user.id}`, { method: 'DELETE', headers: serviceHeaders });
const del = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${user.id}`, { method: 'DELETE', headers: serviceHeaders });
assert.ok(del.ok, 'user deleted');
const ownersLeft = await fetch(`${SUPABASE_URL}/rest/v1/owner_roles?select=user_id&limit=5`, { headers: serviceHeaders }).then(r => r.json());
assert.equal(ownersLeft.length, 0, 'no owner roles remain');
console.log('PASS cleanup → test owner removed, first-run setup open again');
console.log('ALL LIVE E2E CHECKS PASSED');

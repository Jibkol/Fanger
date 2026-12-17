// Official chat-time-credit QA — TEST ONLY. Mocks Supabase REST in the browser (same
// harness as shots-devices.mjs) so the real /chat and /dashboard render with a live
// conversation. Sample data lives only in this script. Captures the 7 time-credit shots.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const BASE = 'http://127.0.0.1:4311';
const OUT = '/home/user/fanger-shots';
mkdirSync(OUT, { recursive: true });

const PROFILE = {
  nickname: 'Ada',
  club: { id: 'club-2', name: 'Manchester City', country: 'England', crest: '/images/club-catalog/16ec0ce6aca5bec5ccb0e15c.webp' },
  country: 'Nigeria', countryIdentity: 'NG',
  player: 'Jay-Jay Okocha', goat: 'Lionel Messi', years: '2000s',
  why: 'First match with my dad.', createdAt: '2026-12-01T10:00:00.000Z',
};
const MOCK_MESSAGES = [
  { id: 'm1', sender_id: 'mock-partner', body: 'Up Chelsea! Did you watch the match last night?', created_at: '2026-12-12T09:41:00Z' },
  { id: 'm2', sender_id: 'mock-me', body: 'I did — that second half was unreal 🔥', created_at: '2026-12-12T09:42:00Z' },
  { id: 'm3', sender_id: 'mock-partner', body: 'Right?! The midfield completely changed the game.', created_at: '2026-12-12T09:43:00Z', reply_to_message_id: 'm2' },
];
const MOCK_REACTIONS = [{ message_id: 'm2', user_id: 'mock-partner', emoji: '🔥' }];
const MOCK_USER = { id: 'mock-me', aud: 'authenticated', role: 'authenticated', email: null, created_at: '2026-12-01T10:00:00.000Z', app_metadata: {}, user_metadata: {} };
const MOCK_SESSION = { access_token: 'mock-access', refresh_token: 'mock-refresh', expires_at: 2147483647, expires_in: 3600000, token_type: 'bearer', user: MOCK_USER };
const rpcReply = (name) => {
  if (name === 'fanger_lookup_active_chat') return [{ result: 'active', session_id: 'sess-mock-1', expires_at: '2027-01-05T00:00:00Z' }];
  if (name === 'heartbeat_fanger_chat') return true;
  if (name === 'get_fanger_match_partner') return [{ nickname: 'Tobi', primary_club: 'Manchester City', country: 'Nigeria', user_id: 'mock-partner' }]; // country NAME only: proves the fallback (old rows lack country_identity)
  return true;
};

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const tap = async (page, sel) => { await page.locator(sel).first().evaluate(el => el.click()); };
const secsOf = (txt) => { const m = txt.trim().match(/^(\d+)h:(\d{2})m:(\d{2})s$/); assert.ok(m, `bad time format: ${txt}`); return +m[1] * 3600 + +m[2] * 60 + +m[3]; };

async function openApp({ w = 393, h = 852, mobile = true, creditSecs = null, path = '/chat' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(([profile, credit]) => {
    localStorage.setItem('fanger-profile', JSON.stringify(profile));
    localStorage.setItem('fanger-active-session', 'sess-mock-1');
    localStorage.setItem('fanger-fan-counted', '1');
    if (credit != null) localStorage.setItem('fanger-time-credit-v1', JSON.stringify({ secs: credit }));
    localStorage.setItem('sb-127-auth-token', JSON.stringify({ access_token: 'mock-access', refresh_token: 'mock-refresh', expires_at: 2147483647, expires_in: 3600000, token_type: 'bearer', user: { id: 'mock-me', aud: 'authenticated', role: 'authenticated', email: null, created_at: '2026-12-01T10:00:00.000Z', app_metadata: {}, user_metadata: {} } }));
  }, [PROFILE, creditSecs]);
  const page = await ctx.newPage();
  await page.route('**/*', route => route.request().url().startsWith(BASE) ? route.continue() : route.abort());
  await page.route('**/fake-supabase/**', route => {
    const path = new URL(route.request().url()).pathname;
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.includes('/auth/v1/user')) return json(MOCK_USER);
    if (path.includes('/auth/v1/')) return json(MOCK_SESSION);
    if (path.includes('/rest/v1/rpc/')) return json(rpcReply(path.split('/rpc/')[1]));
    if (path.includes('/rest/v1/chat_messages')) return json(MOCK_MESSAGES);
    if (path.includes('/rest/v1/chat_message_reactions')) return json(MOCK_REACTIONS);
    if (path.includes('/rest/v1/chat_sessions')) return json({ status: 'active', expires_at: '2027-01-05T00:00:00Z' });
    return json([]);
  });
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  return { ctx, page };
}

// ---------- iPhone chat: placement, format, ticking ----------
const { page: mob } = await openApp();
await mob.waitForSelector('.tc-row-card', { timeout: 15000 });
const placement = await mob.evaluate(() => {
  const bar = document.querySelector('.tc-row-card');
  const section = bar.closest('.conversation');
  const kids = [...section.children].map(k => k.className.split(' ')[0]);
  return { kids, header: section.querySelector('header') === bar.previousElementSibling };
});
assert.ok(placement.header, 'time-credit bar must sit directly under the partner header (profile pic + nickname)');
assert.match(await mob.textContent('.partner-club'), /City|Cityzen|supporter/i); // real fan identity, no placeholder
const barText = await mob.textContent('.partner-bar');
assert.match(barText, /Nigerian/); // country name fallback must resolve the demonym
assert.doesNotMatch(barText, /Country unavailable|Global fan/); // the old bug must be gone
assert.equal((await mob.textContent('.partner-bar .country-flag')).trim(), '🇳🇬'); // name fallback must resolve the flag too
console.log('PASS bar directly under partner header (profile pic + nickname)');

const v1 = secsOf(await mob.textContent('.tc-row-value'));
await mob.waitForTimeout(2300);
const v2 = secsOf(await mob.textContent('.tc-row-value'));
assert.ok(v2 < v1, 'balance must tick while connected');
console.log(`PASS countdown ticking while connected (${v1}s → ${v2}s)`);
await mob.screenshot({ path: `${OUT}/time-credit-chat-iphone.png` });

// ---------- Ad demonstration: label, cancel=no time, claim=+1h ----------
await tap(mob, '.tc-row-add');
await mob.waitForSelector('.tc-ad-modal');
assert.match(await mob.textContent('.tc-ad-modal'), /DEMONSTRATION/);
assert.match(await mob.textContent('.tc-ad-modal'), /no revenue is generated/i);
await mob.screenshot({ path: `${OUT}/time-credit-ad-iphone.png` });
await tap(mob, '.tc-ad-close'); // cancel early
await mob.waitForSelector('.tc-toast');
assert.match(await mob.textContent('.tc-toast'), /no chat time/i);
const vCancel = secsOf(await mob.textContent('.tc-row-value'));
assert.ok(Math.abs(v2 - vCancel) <= 4, 'cancelled ad must add no time');
console.log('PASS ad clearly labelled demonstration; cancel adds no time');

const t0 = Date.now();
const before = secsOf(await mob.textContent('.tc-row-value'));
await tap(mob, '.tc-row-add');
await mob.waitForSelector('.tc-ad-claim', { timeout: 12000 });
await tap(mob, '.tc-ad-claim');
await mob.waitForSelector('.tc-toast-ok');
const after = secsOf(await mob.textContent('.tc-row-value'));
const elapsed = (Date.now() - t0) / 1000;
const gained = after - before + elapsed; // what the claim added, plus what ticking consumed meanwhile
assert.ok(Math.abs(gained - 3600) <= 3, `claim must add exactly +1h (model gain ${gained}s)`);
console.log(`PASS completed ad adds exactly +01:00:00 (${before}s → ${after}s)`);

// ---------- Homepage card: same balance, under the identity block, not under the group card ----------
await tap(mob, 'nav.dash-nav a[href="/dashboard"]'); // SPA navigation: chat stays mounted behind
await mob.waitForSelector('.dash-tc-slot .tc-row-card', { timeout: 15000 });
const homeOrder = await mob.evaluate(() => {
  const main = document.querySelector('.dash-main');
  const kids = [...main.children].map(k => k.className.split(' ')[0]);
  return kids;
});
const iWelcome = homeOrder.indexOf('dash-welcome');
const iSlot = homeOrder.indexOf('dash-tc-slot');
const iCards = homeOrder.indexOf('dash-cards');
assert.ok(iSlot === iWelcome + 1, `card must be right under the identity block (order: ${homeOrder})`);
assert.ok(iSlot < iCards, 'card must NOT sit under the group-chat card');
const both = await mob.evaluate(() => ({
  home: document.querySelector('.dash-tc-slot .tc-row-value').textContent,
  chat: document.querySelector('.chat-page .tc-row-value').textContent,
}));
assert.equal(both.home, both.chat, `homepage card and chat strip must show the same balance (${both.home} vs ${both.chat})`);
const homeVal = secsOf(both.home);
assert.ok(homeVal > 3600, 'claimed hour must be reflected on the homepage card');
console.log('PASS homepage card right under profile identity (not under the group card); balance consistent');
await mob.screenshot({ path: `${OUT}/time-credit-home-iphone.png` });

// ---------- Low-time state ----------
{
  const { page } = await openApp({ creditSecs: 45 });
  await page.waitForSelector('.tc-row-value', { timeout: 15000 });
  assert.ok(await page.locator('.tc-row-value.tc-value-critical').count(), 'critical low-time state expected at 45s');
  await page.screenshot({ path: `${OUT}/time-credit-lowtime-iphone.png` });
  console.log('PASS subtle low-time visual state (45s)');
  await page.context().close();
}

// ---------- Expiry: auto-end + polished notice ----------
{
  const { page } = await openApp({ creditSecs: 3 });
  await page.waitForSelector('.tc-expire-card', { timeout: 15000 });
  assert.match(await page.textContent('.tc-expire-card'), /Chat time expired/);
  const disabled = await page.locator('.composer textarea').isDisabled();
  assert.ok(disabled, 'chat must auto-terminate at zero');
  await page.screenshot({ path: `${OUT}/time-credit-expiry-iphone.png` });
  console.log('PASS zero balance auto-terminates the chat with a polite expiry notice');
  await page.context().close();
}

// ---------- Desktop ----------
{
  const { page } = await openApp({ w: 1366, h: 768, mobile: false });
  await page.waitForSelector('.tc-row-card', { timeout: 15000 });
  await page.screenshot({ path: `${OUT}/time-credit-chat-pc.png` });
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.dash-tc-slot .tc-row-card', { timeout: 15000 });
  await page.screenshot({ path: `${OUT}/time-credit-home-pc.png` });
  console.log('PASS desktop chat + home render the time-credit UI');
  await page.context().close();
}

await browser.close();
console.log('ALL OFFICIAL TIME-CREDIT CHECKS PASSED');

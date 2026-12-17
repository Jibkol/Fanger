// Screenshot harness — TEST ONLY. Mocks Supabase REST in the browser so the chat UI can be
// captured with sample messages. No fake data ever lives in product code.
// Sample labels: screenshots with messages are clearly sample conversations (see file names).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.PREVIEW_BASE || 'http://127.0.0.1:4311';
const OUT = process.env.SHOT_DIR || '/home/user/fanger-shots';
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
  { id: 'm4', sender_id: 'mock-me', body: 'Honestly, best game of the season so far.', created_at: '2026-12-12T09:44:00Z' },
  { id: 'm5', sender_id: 'mock-partner', body: 'We have to do this again after the weekend games.', created_at: '2026-12-12T09:45:00Z' },
];
const MOCK_REACTIONS = [
  { message_id: 'm2', user_id: 'mock-partner', emoji: '🔥' }, { message_id: 'm2', user_id: 'mock-me', emoji: '🔥' },
  { message_id: 'm4', user_id: 'mock-partner', emoji: '💙' }, { message_id: 'm4', user_id: 'mock-me', emoji: '💙' },
  { message_id: 'm5', user_id: 'mock-me', emoji: '❤️' },
];
const MOCK_USER = { id: 'mock-me', aud: 'authenticated', role: 'authenticated', email: null, created_at: '2026-12-01T10:00:00.000Z', app_metadata: {}, user_metadata: {} };
const MOCK_SESSION = { access_token: 'mock-access', refresh_token: 'mock-refresh', expires_at: 2147483647, expires_in: 3600000, token_type: 'bearer', user: MOCK_USER };

const rpcReply = (name) => {
  if (name === 'fanger_lookup_active_chat') return [{ result: 'active', session_id: 'sess-mock-1', expires_at: '2027-01-05T00:00:00Z' }];
  if (name === 'heartbeat_fanger_chat') return true;
  if (name === 'get_fanger_match_partner') return [{ nickname: 'Tobi', primary_club: 'Manchester City', country_identity: 'NG', user_id: 'mock-partner' }];
  return true;
};

const devices = [
  { name: 'iphone-15-393x852', w: 393, h: 852, mobile: true },
  { name: 'galaxy-s24-412x915', w: 412, h: 915, mobile: true },
  { name: 'galaxy-a15-360x800', w: 360, h: 800, mobile: true },
  { name: 'tablet-768x1024', w: 768, h: 1024, mobile: true },
  { name: 'pc-1366x768', w: 1366, h: 768, mobile: false },
];

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const report = [];

for (const d of devices) {
  const ctx = await browser.newContext({
    viewport: { width: d.w, height: d.h },
    deviceScaleFactor: 2,
    isMobile: d.mobile,
    hasTouch: d.mobile,
    userAgent: d.mobile
      ? `Mozilla/5.0 (${d.name}) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1`
      : undefined,
  });
  await ctx.addInitScript((profile) => {
    localStorage.setItem('fanger-profile', JSON.stringify(profile));
    localStorage.setItem('fanger-active-session', 'sess-mock-1');
    localStorage.setItem('fanger-fan-counted', '1');
    localStorage.setItem('sb-127-auth-token', JSON.stringify({ access_token: 'mock-access', refresh_token: 'mock-refresh', expires_at: 2147483647, expires_in: 3600000, token_type: 'bearer', user: { id: 'mock-me', aud: 'authenticated', role: 'authenticated', email: null, created_at: '2026-12-01T10:00:00.000Z', app_metadata: {}, user_metadata: {} } }));
  }, PROFILE);

  const page = await ctx.newPage();
  // 1) abort anything external
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(BASE)) return route.continue();
    return route.abort();
  });
  // 2) mock the fake supabase base (registered later = matched first)
  await page.route('**/fake-supabase/**', route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.includes('/auth/v1/user')) return json(MOCK_USER);
    if (path.includes('/auth/v1/')) return json(MOCK_SESSION);
    if (path.includes('/rest/v1/rpc/')) {
      return json(rpcReply(path.split('/rpc/')[1]));
    }
    if (path.includes('/rest/v1/chat_messages')) return json(MOCK_MESSAGES);
    if (path.includes('/rest/v1/chat_message_reactions')) return json(MOCK_REACTIONS);
    if (path.includes('/rest/v1/chat_sessions')) return json({ status: 'active', expires_at: '2027-01-05T00:00:00Z' });
    if (path.includes('/rest/v1/profiles')) return json([]);
    return json([]);
  });

  const shot = async (name) => {
    await page.screenshot({ path: `${OUT}/${d.name}-${name}.png` });
    const metrics = await page.evaluate(() => ({
      scrollH: document.scrollingElement.scrollHeight,
      innerH: window.innerHeight,
      bodyScroll: document.body.scrollHeight,
    }));
    report.push({ device: d.name, name, ...metrics, fits: metrics.scrollH <= metrics.innerH + 2 });
    console.log(`${d.name}-${name}: scrollH=${metrics.scrollH} innerH=${metrics.innerH} fits=${metrics.scrollH <= metrics.innerH + 2}`);
  };
  const settle = (ms = 2200) => page.waitForTimeout(ms);

  // HOME — clean context (no profile: '/' redirects to the dashboard when a profile exists)
  {
    const cleanCtx = await browser.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: 2, isMobile: d.mobile, hasTouch: d.mobile });
    const cleanPage = await cleanCtx.newPage();
    await cleanPage.route('**/*', route => route.request().url().startsWith(BASE) ? route.continue() : route.abort());
    await cleanPage.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await cleanPage.waitForTimeout(2200);
    await cleanPage.screenshot({ path: `${OUT}/${d.name}-home.png` });
    await cleanCtx.close();
    console.log(`${d.name}-home captured (clean context)`);
  }

  // DASHBOARD
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded' });
  await settle();
  await shot('dashboard');

  // CHAT with sample messages
  await page.goto(`${BASE}/chat`, { waitUntil: 'domcontentloaded' });
  try { await page.waitForSelector('.message-row', { timeout: 9000 }); } catch { console.log(`${d.name}: no messages rendered`); }
  await settle(1400);
  await shot('chat-SAMPLE-messages');

  // Message actions ON the bubble (tap the message text)
  const bubbles = page.locator('.message-bubble > p');
  if (await bubbles.count() > 2) {
    await bubbles.nth(2).click({ force: true });
    await page.waitForTimeout(400);
    await shot('chat-SAMPLE-actions-on-bubble');
    // reaction picker open
    const reactBtn = page.locator('.message-actions-floating button', { hasText: 'React' });
    if (await reactBtn.count() > 0) {
      await reactBtn.first().click();
      await page.waitForTimeout(400);
      await shot('chat-SAMPLE-reaction-picker');
    }
  }

  await ctx.close();
}

await browser.close();
console.log('SUMMARY', JSON.stringify(report.filter(r => r.name.includes('chat')), null, 1));

import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4311';
const shot = async (viewport, isMobile, path) => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport, isMobile, hasTouch: isMobile, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.route('**/api/owner/session', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ setup_required: true }) }));
  await page.goto(`${base}/owner-portal`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#owner-setup-email');
  await page.fill('#owner-setup-email', 'owner@example.com');
  await page.fill('#owner-setup-password', 'a-very-strong-password');
  await page.fill('#owner-setup-confirm', 'a-very-strong-password');
  await page.screenshot({ path });
  await browser.close();
  console.log('saved', path);
};

await shot({ width: 393, height: 852 }, true, '/home/user/fanger-shots/owner-setup-iphone.png');
await shot({ width: 1280, height: 800 }, false, '/home/user/fanger-shots/owner-setup-desktop.png');
console.log('OWNER SETUP SHOTS OK');

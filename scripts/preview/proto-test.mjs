import { chromium } from 'playwright';
const B='http://127.0.0.1:4311';
const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true});
page.on('pageerror',e=>console.log('PAGEERROR',e.message));
await page.route('**/*',r=>r.request().url().startsWith(B)||r.request().url().startsWith('data:')?r.continue():r.abort());
await page.goto(`${B}/prototype.html`,{waitUntil:'domcontentloaded'});
await page.waitForTimeout(800);
// 1. send a message
await page.fill('#input','Hello from Lagos! Testing the prototype.');
await page.click('#send');
await page.waitForTimeout(300);
console.log('sent rows:', await page.locator('.row.own').count());
console.log('meta inside own bubble:', await page.locator('.row.own .bubble .meta').count());
console.log('tick svg inside:', await page.locator('.row.own .bubble .meta svg').count());
await page.waitForTimeout(2200); // simulated reply
console.log('them rows after reply:', await page.locator('.row:not(.own):not(.typing)').count());
// 2. tap a bubble -> React chip only
await page.locator('.row.own .bubble').last().click({force:true});
await page.waitForTimeout(300);
console.log('tap-menu buttons:', await page.locator('.tap-menu button').allTextContents());
// 3. React -> picker -> choose
await page.locator('.tap-menu button').click();
await page.waitForTimeout(250);
console.log('picker emojis:', await page.locator('.picker button').count());
await page.locator('.picker button[data-pick="🔥"]').click();
await page.waitForTimeout(250);
console.log('badge on own bubble:', await page.locator('.row.own .badge button').allTextContents());
// 4. swipe to reply (mouse drag on a partner bubble)
const bubble=page.locator('.row:not(.own) .bubble-wrap').last();
const bb=await bubble.boundingBox();
await page.mouse.move(bb.x+20,bb.y+bb.height/2);
await page.mouse.down();
for(let i=1;i<=8;i++) await page.mouse.move(bb.x+20+i*9,bb.y+bb.height/2);
await page.mouse.up();
await page.waitForTimeout(300);
console.log('reply strip open:', await page.locator('#replyStrip.on').count(), '| author:', await page.locator('#rsAuthor').textContent());
// 5. switch fan tab
await page.locator('.fan-tab[data-id="dortmund"]').click();
await page.waitForTimeout(300);
console.log('header who:', await page.locator('#hWho').textContent(), '| club:', (await page.locator('#hClub').textContent()).trim());
await page.locator('.fan-tab[data-id="mengao"]').click();
await page.waitForTimeout(300);
console.log('mengao label rows:', await page.locator('.row:not(.own) .author').first().textContent());
await page.locator('.fan-tab[data-id="gooner"]').click();
await page.waitForTimeout(300);
await page.screenshot({path:'/home/user/fanger-shots/prototype-iphone.png'});
console.log('screenshot saved');
await browser.close();

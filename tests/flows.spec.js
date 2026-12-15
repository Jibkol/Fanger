import { test, expect } from '@playwright/test';

async function openSetup(page) {
  await page.goto('/');
  await page.getByRole('button', {name:/Create your fan identity/}).first().click();
}

async function completeRequiredSetup(page) {
  await page.getByRole('button', {name:'Chelsea', exact:true}).first().click();
  await page.getByRole('textbox', {name:'Player name'}).fill('Lionel Messi');
  await page.getByRole('button', {name:'Less than 1 year'}).click();
}

test('landing opens one-page setup with five questions and exactly 12 featured clubs', async ({page}) => {
  await openSetup(page);
  await expect(page.getByRole('heading', {name:/Which club do you support/})).toBeVisible();
  await expect(page.getByRole('heading', {name:/Who is your favorite player/})).toBeVisible();
  await expect(page.getByRole('heading', {name:/How long have you been supporting your team/})).toBeVisible();
  await expect(page.getByRole('heading', {name:/Who is the GOAT/})).toBeVisible();
  await expect(page.getByRole('heading', {name:/What is your favorite memory of your team/})).toBeVisible();
  await expect(page.getByRole('button', {name:/Create My Fan Identity/})).toBeVisible();
  await expect(page.locator('.hero-art')).toHaveCount(0);
  await expect(page.locator('.ball-stage')).toBeVisible();
  await expect(page.getByRole('button', {name:/Find your people/})).toBeVisible();
  await expect(page.getByRole('button', {name:/Next/})).toHaveCount(0);
  await expect(page.getByRole('group', {name:'Featured football clubs'}).getByRole('button')).toHaveCount(12);
  await expect(page.getByRole('textbox', {name:'Search clubs'})).toHaveValue('');
  await page.getByRole('textbox', {name:'Search clubs'}).fill('Santos');
  const searchResults=page.getByRole('group', {name:'Club search results'});
  await expect(searchResults.getByRole('button', {name:/Santos FC/})).toBeVisible();
  await expect(searchResults.getByRole('button', {name:/Santos Laguna/})).toBeVisible();
  await expect(page.getByRole('group', {name:'Featured football clubs'})).toHaveCount(0);
  await searchResults.getByRole('button', {name:/Santos FC/}).click();
  await expect(page.locator('.club-selection-summary')).toContainText('Santos FC');
  await page.getByRole('textbox', {name:'Search clubs'}).fill('');
  await expect(page.getByRole('group', {name:'Featured football clubs'}).getByRole('button')).toHaveCount(12);
  await expect(page.locator('.club-selection-summary')).toContainText('Santos FC');
  await page.getByRole('textbox', {name:'Search clubs'}).fill('Barcelona');
  const barcelona=page.getByRole('group', {name:'Club search results'}).getByRole('button', {name:'Barcelona', exact:true});
  await expect(barcelona.locator('.search-club-meta')).toHaveText('Spain');
  await expect(page.getByRole('textbox', {name:'Player name'})).toBeVisible();
  await expect(page.locator('#player-group img')).toHaveCount(0);
  await expect(page.locator('#player-group button')).toHaveCount(0);
});

test('required answers validate inline; optional choices can be cleared', async ({page}) => {
  await openSetup(page);
  await page.getByRole('button', {name:/Create My Fan Identity/}).click();
  await expect(page.getByText('Choose one club to continue.')).toBeVisible();
  await expect(page.getByText('Choose your favorite player to continue.')).toBeVisible();
  await expect(page.getByText('Choose how long you have supported your team.')).toBeVisible();
  await page.getByRole('button', {name:'Diego Maradona'}).click();
  await expect(page.getByRole('button', {name:'Diego Maradona'})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button', {name:'Clear GOAT choice'}).click();
  await expect(page.getByRole('button', {name:'Diego Maradona'})).toHaveAttribute('aria-pressed','false');
  await page.getByLabel('Your football memory (optional)').fill('The night we watched the final together.');
  await expect(page.getByText('40/180')).toBeVisible();
});

test('submits one-page identity locally and opens the local chat preview', async ({page}) => {
  await openSetup(page);
  await completeRequiredSetup(page);
  await page.getByRole('textbox', {name:'Player name'}).fill('Pelé');
  await page.getByLabel('Your football memory (optional)').fill('A family tradition and one impossible goal.');
  await page.getByRole('button', {name:/Create My Fan Identity/}).click();
  await expect(page.getByText('LOCAL DEMO · NOT LIVE')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fanger-profile')||'null')?.years)).toBe('Less than 1 year');
  await expect(page.getByText(/This is a local chat preview. The other fan is not real./)).toBeVisible();
  await expect(page.getByText('Nigeria')).toBeVisible();
  await expect(page.getByText('Barcelona')).toBeVisible();
  await page.getByRole('textbox', {name:'Type a message'}).fill('Come on you Blues');
  await page.getByRole('button', {name:/Send message/}).click();
  await expect(page.getByText('Come on you Blues')).toBeVisible();
  await expect(page.locator('.message-own').last()).toHaveCSS('justify-content','flex-end');
  await expect(page.locator('.message-row:not(.message-own)').last()).toHaveCSS('justify-content','flex-start');
  await expect(page.getByRole('status', {name:'Fan is typing'})).toBeVisible();
});

test("fans can enter any player's name", async ({page}) => {
  await openSetup(page);
  await page.getByRole('button', {name:'Chelsea', exact:true}).first().click();
  await page.getByRole('textbox', {name:'Player name'}).fill('Nwankwo Kanu');
  await page.getByRole('button', {name:'4–7 years'}).click();
  await page.getByRole('button', {name:/Create My Fan Identity/}).click();
  await expect(page.getByText('LOCAL DEMO · NOT LIVE')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fanger-profile')||'null')?.player)).toBe('Nwankwo Kanu');
});

test('chat composer shows the skip mode and keeps the preview honest', async ({page}) => {
  await page.goto('/');
  await page.evaluate(()=>localStorage.setItem('fanger-profile',JSON.stringify({club:{name:'Chelsea',country:'England',crest:''},nickname:'Blue Fan',player:'Didier Drogba',years:'4–7 years'})));
  await page.reload();
  await page.getByRole('button',{name:/Find your next football friend/}).first().click();
  await expect(page.getByText('LOCAL DEMO · NOT LIVE')).toBeVisible();
  await expect(page.getByText('Nigeria')).toBeVisible();
  await expect(page.getByText('Barcelona')).toBeVisible();
  const skip=page.locator('.skip-button');
  const input=page.getByRole('textbox',{name:'Type a message'});
  await expect(skip).toBeVisible();
  await expect(input).toHaveAttribute('placeholder','Type a message...');
  await skip.click();
  await expect(input).toHaveCount(0);
  await expect(page.locator('.full-swipe-surface')).toContainText('Swipe to skip →');
  await page.locator('.full-swipe-surface').press('Escape');
  await expect(input).toHaveAttribute('placeholder','Type a message...');
  await expect(page.getByRole('button',{name:'Block'})).toHaveCount(0);
});

test('owner portal route is private and shows no metrics while its API is unconfigured', async ({page}) => {
  await page.goto('/owner-portal');
  await expect(page.getByRole('heading', {name:/FANGER Owner/})).toBeVisible();
  await expect(page.getByText(/There is no public owner registration|no public owner registration/i)).toBeVisible();
  await expect(page.getByLabel('Owner email')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByText(/Owner authentication is not configured in this environment/)).toBeVisible();
  await expect(page.getByText('LIVE USERS')).toHaveCount(0);
  await expect(page.getByText('No telemetry connected')).toHaveCount(0);
});

test('local owner walkthrough is clearly unauthenticated and keeps connected metrics unavailable', async ({page}) => {
  await page.goto('/owner-portal');
  await expect(page.getByRole('button',{name:'Open local UI demo'})).toBeVisible();
  await page.getByRole('button',{name:'Open local UI demo'}).click();
  await expect(page.getByText('Local UI demo — not authenticated.')).toBeVisible();
  await expect(page.getByText('LOCAL DEMO · NOT AUTHENTICATED')).toBeVisible();
  await expect(page.getByText('OWNER SESSION ACTIVE')).toHaveCount(0);
  await page.getByRole('link',{name:'Club intelligence'}).click();
  await expect(page.getByRole('heading',{name:'Club support × GOAT choice'})).toBeVisible();
  await expect(page.getByText('Local UI demo: owner analytics are not requested and no server data is loaded.')).toBeVisible();
});

test('mobile setup stays on one scrollable page and keeps the final action available', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await openSetup(page);
  await expect(page.getByRole('heading', {name:/Which club do you support/})).toBeVisible();
  await expect(page.getByRole('button', {name:/Create My Fan Identity/})).toBeVisible();
  await expect(page.getByRole('group', {name:'Featured football clubs'}).getByRole('button')).toHaveCount(12);
});

test('chat preview allows messages beyond the old 500-character cap', async ({page}) => {
  await openSetup(page);
  await completeRequiredSetup(page);
  await page.getByRole('button', {name:/Create My Fan Identity/}).click();
  const message='M'.repeat(1000);
  const composer=page.getByRole('textbox', {name:'Type a message'});
  await composer.fill(message);
  await expect(composer).toHaveValue(message);
  await expect(page.getByText(/\/500/)).toHaveCount(0);
});

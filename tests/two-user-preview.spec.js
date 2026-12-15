import { test, expect } from '@playwright/test';

test('two simulated users exchange messages, replies and reactions', async ({page}) => {
  await page.goto('/two-user-preview');
  await expect(page.getByText('ISOLATED DEVELOPMENT PREVIEW')).toBeVisible();
  const a=page.getByRole('region',{name:'User A chat'}), b=page.getByRole('region',{name:'User B chat'});
  await a.getByLabel('Message from User A').fill('Hello from A');
  await expect(b.getByText('User A is typing… (simulated)')).toBeVisible();
  await a.getByRole('button',{name:'Send'}).click();
  await expect(b.getByText('Hello from A')).toBeVisible();
  await b.getByRole('button',{name:'Reply',exact:true}).click();
  await expect(b.getByText('Replying to User A: Hello from A')).toBeVisible();
  await b.getByLabel('Message from User B').fill('Hello from B');
  await b.getByRole('button',{name:'Send'}).click();
  await expect(a.getByText('Hello from B')).toBeVisible();
  await a.getByRole('button',{name:'Go to original message'}).click();
  const target=a.locator('article').filter({hasText:'Hello from A'}).first();
  await target.locator('summary').click();
  await target.getByRole('button',{name:'React ⚽'}).click();
  await expect(b.locator('article').filter({hasText:'Hello from A'}).first().getByLabel('Reactions')).toHaveText('⚽');
  await page.getByRole('button',{name:'Reset preview'}).click();
  await expect(a.getByText('Hello from A')).toHaveCount(0);
});

test('mobile viewport and simulated connection controls', async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto('/two-user-preview');
  const a=page.getByRole('region',{name:'User A chat'}), b=page.getByRole('region',{name:'User B chat'});
  await a.getByLabel('Online').uncheck();
  await a.getByLabel('Message from User A').fill('Offline draft');
  await expect(a.getByRole('button',{name:'Send'})).toBeDisabled();
  await expect(b.getByText('User A is simulated offline')).toBeVisible();
  await a.getByLabel('Online').check();
  await a.getByRole('button',{name:'Send'}).click();
  await expect(b.getByText('Offline draft')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

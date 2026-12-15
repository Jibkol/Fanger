import { test, expect } from '@playwright/test';

test('local profile is clearly distinguished from an unsuccessful cloud save', async ({page}) => {
  await page.route('**/auth/v1/signup*', route => route.fulfill({
    status: 400,
    contentType: 'application/json',
    body: JSON.stringify({message:'Anonymous sign-ins are disabled'}),
  }));
  await page.goto('/');
  await page.getByRole('button', {name:/Create your fan identity/}).first().click();
  await page.getByRole('button', {name:'Arsenal',exact:true}).first().click();
  await page.getByRole('textbox', {name:'Player name'}).fill('Lionel Messi');
  await page.getByRole('button', {name:'1–3 years'}).click();
  await page.getByRole('button', {name:/Create My Fan Identity/}).click();
  await expect(page.getByRole('status')).toContainText('Saved in this browser only. Cloud sync could not be completed because anonymous sign-in is disabled.');
  await expect(page.getByText('LOCAL DEMO · NOT LIVE')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fanger-profile')||'null')?.club?.name)).toBe('Arsenal');
});

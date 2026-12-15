import { test, expect } from '@playwright/test';

test('demo shows country then crest then club nickname, report, and message reply', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.removeItem('fanger-active-session');
    localStorage.setItem('fanger-profile', JSON.stringify({ club:{name:'Chelsea',country:'England',crest:''}, nickname:'Test Fan', player:'Player' }));
  });
  await page.reload();
  await page.getByRole('button', {name:/Find your next football friend/}).first().click();
  await expect(page.locator('.partner-country')).toContainText('Nigerian');
  await expect(page.locator('.partner-country')).not.toContainText('Culer');
  await expect(page.locator('.partner-club')).toContainText('Culer');
  await expect(page.locator('.partner-club .crest-image')).toHaveCount(1);
  await page.getByRole('button',{name:'Chat menu'}).click();
  await page.getByRole('button',{name:'Report',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('local demo');
  await expect(page.getByRole('button',{name:'Submit report'})).toBeDisabled();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('button',{name:'Reply to message'}).first().click();
  await expect(page.locator('.reply-preview')).toContainText('Replying to Fan');
  await page.getByRole('textbox',{name:'Type a message'}).fill('My reply');
  await page.getByRole('button',{name:'Send message'}).click();
  await expect(page.locator('.message-own .quoted-message')).toContainText('Great to meet another football fan');
  await expect(page.locator('.message-own .message-bubble')).toContainText('My reply');
});

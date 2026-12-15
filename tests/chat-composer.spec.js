import { test, expect } from '@playwright/test';
import { CHAT_THEMES, chatTextColor } from '../src/chatThemes.js';

async function openChat(page, clubName='Chelsea') {
  await page.goto('/');
  await page.evaluate(club=>localStorage.setItem('fanger-profile',JSON.stringify({
    club:{name:club,country:'England',crest:''},nickname:'Test Fan',player:'Didier Drogba',years:'4–7 years'
  })),clubName);
  await page.reload();
  await page.getByRole('button',{name:/Find your next football friend/}).first().click();
  await expect(page.locator('.conversation')).toBeVisible();
}

const queuedResponse = route => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{result:'queued',session_id:null}])});

async function mockEmptyQueue(page) {
  await page.route('**/rest/v1/rpc/start_fanger_match*',queuedResponse);
  await page.route('**/rest/v1/rpc/leave_fanger_match_queue*',route=>route.fulfill({status:200,contentType:'application/json',body:'true'}));
}

test('composer starts with visible skip, normal placeholder and club-themed send action',async({page})=>{
  await openChat(page,'Chelsea');
  const skip=page.locator('.skip-button');
  const input=page.getByRole('textbox',{name:'Type a message'});
  const send=page.getByRole('button',{name:'Send message'});
  await expect(skip).toBeVisible();
  await expect(input).toHaveAttribute('placeholder','Type a message...');
  await expect(send).toHaveCSS('background-color','rgb(3, 70, 148)');
  await input.fill('Come on you Blues');
  await send.click();
  await expect(page.locator('.message-own .message-bubble').last()).toHaveCSS('background-color','rgb(3, 70, 148)');
  await expect(page.locator('.message-own .message-bubble').last()).toHaveCSS('color','rgb(255, 255, 255)');
  await expect(page.locator('.message-row:not(.message-own) .message-bubble').first()).toHaveCSS('background-color','rgb(0, 0, 0)');
  await expect(page.locator('.message-row:not(.message-own) .message-bubble').first()).toHaveCSS('color','rgb(255, 255, 255)');
});

test('white club theme uses black text on send and outgoing bubble',async({page})=>{
  await openChat(page,'Real Madrid');
  const send=page.getByRole('button',{name:'Send message'});
  await expect(send).toHaveCSS('background-color','rgb(255, 255, 255)');
  await expect(send).toHaveCSS('color','rgb(0, 0, 0)');
  await page.getByRole('textbox',{name:'Type a message'}).fill('Hala Madrid');
  await send.click();
  await expect(page.locator('.message-own .message-bubble').last()).toHaveCSS('background-color','rgb(255, 255, 255)');
  await expect(page.locator('.message-own .message-bubble').last()).toHaveCSS('color','rgb(0, 0, 0)');
});

test('club themes select readable black or white text',()=>{
  const luminance=hex=>{
    const c=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*c[0]+.7152*c[1]+.0722*c[2];
  };
  expect(CHAT_THEMES.Chelsea).toBe('#034694');
  expect(CHAT_THEMES.Arsenal).toBe('#DB0007');
  expect(CHAT_THEMES['Real Madrid']).toBe('#FFFFFF');
  expect(CHAT_THEMES['Manchester United']).toBe('#DA291C');
  for(const background of Object.values(CHAT_THEMES)){
    const text=chatTextColor(background);
    expect(['#000000','#FFFFFF']).toContain(text);
    const a=luminance(background),b=luminance(text),contrast=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
});

test('first tap replaces the message field with a full-width swipe surface; Escape cancels',async({page})=>{
  await openChat(page);
  const skip=page.locator('.skip-button');
  const input=page.getByRole('textbox',{name:'Type a message'});
  await skip.click();
  await expect(input).toHaveCount(0);
  const surface=page.locator('.full-swipe-surface');
  await expect(surface).toBeVisible();
  await expect(surface).toContainText('Swipe to skip →');
  await expect(surface).toHaveCSS('width',await page.locator('.composer-integrated').evaluate(el=>`${el.getBoundingClientRect().width}px`));
  await surface.press('Escape');
  await expect(input).toHaveAttribute('placeholder','Type a message...');
  await expect(page.locator('.skip-button')).toBeVisible();
});

test('skip mode automatically resets after a few seconds',async({page})=>{
  await openChat(page);
  const skip=page.locator('.skip-button');
  const input=page.getByRole('textbox',{name:'Type a message'});
  await skip.click();
  await expect(page.locator('.full-swipe-surface')).toBeVisible();
  await expect(input).toHaveCount(0);
  await expect(input).toHaveAttribute('placeholder','Type a message...', {timeout:6000});
  await expect(page.locator('.skip-button')).toBeVisible();
});

test('second tap requests matching and reports an empty queue without inventing a fan',async({page})=>{
  test.setTimeout(18000);
  await mockEmptyQueue(page);
  await openChat(page);
  const skip=page.locator('.skip-button');
  await skip.click();
  await page.locator('.full-swipe-surface').click();
  await expect(page.locator('.finding-state')).toBeVisible();
  await expect(page.getByText('No fan is available right now. This local preview has no live matches.')).toBeVisible({timeout:10000});
  await expect(page.getByText('Nigeria')).toBeVisible();
  await expect(page.getByText('Barcelona')).toBeVisible();
});

test('a deliberate full swipe confirms skip and still requires a real match',async({page})=>{
  test.setTimeout(18000);
  await mockEmptyQueue(page);
  await openChat(page);
  await page.locator('.skip-button').click();
  const surface=page.locator('.full-swipe-surface');
  const box=await surface.boundingBox();
  await page.mouse.move(box.x+8,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width-5,box.y+box.height/2,{steps:12});
  await page.mouse.up();
  await expect(page.locator('.finding-state')).toBeVisible();
  await expect(page.getByText('No fan is available right now. This local preview has no live matches.')).toBeVisible({timeout:10000});
  await expect(page.getByText('Barcelona')).toBeVisible();
});

test('short swipe across the expanded control does not confirm skip',async({page})=>{
  await openChat(page);
  await page.locator('.skip-button').click();
  const surface=page.locator('.full-swipe-surface');
  const box=await surface.boundingBox();
  await page.mouse.move(box.x+8,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+28,box.y+box.height/2);
  await page.mouse.up();
  await expect(surface).toBeVisible();
  await expect(page.getByText('Nigeria')).toBeVisible();
});

test('matching server failure leaves preview honest and does not cycle sample fans',async({page})=>{
  await page.route('**/rest/v1/rpc/start_fanger_match*',route=>route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({message:'temporary failure'})}));
  await openChat(page);
  await page.locator('.skip-button').click();
  await page.locator('.full-swipe-surface').click();
  await expect(page.getByText('Matching is unavailable right now. Your preview chat has not been replaced.')).toBeVisible();
  await expect(page.getByText('Nigeria')).toBeVisible();
  await expect(page.getByText('Barcelona')).toBeVisible();
});

test('offline state disables skip without a browser recovery countdown or accidental skip',async({page,context})=>{
  await openChat(page);
  await context.setOffline(true);
  await expect(page.getByText('Connection lost. Your chat is paused; this is not a Skip.')).toBeVisible();
  await expect(page.locator('.skip-button')).toBeDisabled();
  await expect(page.getByText('Nigeria')).toBeVisible();
  await expect(page.getByText(/90 seconds|two minutes|2 minutes/i)).toHaveCount(0);
  await context.setOffline(false);
  await expect(page.getByText('Connection restored.')).toBeVisible();
});

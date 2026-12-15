import {test,expect} from '@playwright/test';
// REAL STAGING DATA IS CREATED. Never run against production. No mock routes.
async function onboard(page,club){
  await page.goto('/');
  await page.getByRole('button',{name:/Create your fan identity/i}).first().click();
  await page.getByRole('button',{name:club,exact:true}).first().click();
  await page.getByRole('textbox',{name:'Player name'}).fill('Staging test');
  await page.getByRole('button',{name:'Less than 1 year'}).click();
  await page.getByRole('button',{name:/Create My Fan Identity/i}).click();
  await expect(page.getByText('NO ACTIVE CHAT')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k))),{timeout:15000}).toBe(true);
}
test('two independent anonymous browsers match and exchange persisted messages',async({browser})=>{
  const ca=await browser.newContext(),cb=await browser.newContext(),cc=await browser.newContext();
  try{
    const a=await ca.newPage(),b=await cb.newPage();
    await Promise.all([onboard(a,'Chelsea'),onboard(b,'Arsenal')]);
    const ids=await Promise.all([a,b].map(p=>p.evaluate(()=>{const k=Object.keys(localStorage).find(k=>/^sb-.*-auth-token$/.test(k));return JSON.parse(localStorage.getItem(k)||'null')?.user?.id||null;})));
    expect(ids[0]&&ids[1]&&ids[0]!==ids[1]).toBeTruthy();
    await Promise.all([a,b].map(p=>p.getByRole('button',{name:'Find a fan'}).click()));
    await expect(a.getByText('LIVE CHAT')).toBeVisible({timeout:20000});
    await expect(b.getByText('LIVE CHAT')).toBeVisible({timeout:20000});
    await a.getByLabel('Type a message').fill('Staging message A'); await a.getByRole('button',{name:'Send message'}).click();
    await expect(b.getByText('Staging message A')).toBeVisible({timeout:15000});
    await b.getByLabel('Type a message').fill('Staging message B'); await b.getByRole('button',{name:'Send message'}).click();
    await expect(a.getByText('Staging message B')).toBeVisible({timeout:15000});
    await a.reload(); await expect(a.getByText('Staging message B')).toBeVisible({timeout:15000});
    // Third independent identity must not be able to fetch this room by ID.
    const c=await cc.newPage(); await onboard(c,'Barcelona');
    const room=await a.evaluate(()=>localStorage.getItem('fanger-active-session'));
    expect(room).toBeTruthy();
    const denied=await c.evaluate(async({room,endpoint,key})=>{
      const k=Object.keys(localStorage).find(x=>/^sb-.*-auth-token$/.test(x));
      const token=JSON.parse(localStorage.getItem(k)||'null')?.access_token;
      if(!token)return {ok:false,count:-1};
      const r=await fetch(`${endpoint}/rest/v1/chat_sessions?select=id&id=eq.${encodeURIComponent(room)}`,{headers:{apikey:key,Authorization:`Bearer ${token}`}});
      const rows=await r.json();return {ok:r.ok,count:Array.isArray(rows)?rows.length:-1};
    },{room,endpoint:process.env.VITE_SUPABASE_URL.replace(/\/$/,''),key:process.env.VITE_SUPABASE_PUBLISHABLE_KEY});
    expect(denied).toEqual({ok:true,count:0});
  } finally {await ca.close();await cb.close();await cc.close();}
});

import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

// Self-contained fixture, loopback only. Never contacts Supabase or a real owner API.
let server, base;
test.beforeAll(async () => {
  const worker = await readFile(new URL('../public/sw.js', import.meta.url));
  server = createServer((req, res) => {
    if (req.url === '/sw.js') { res.writeHead(200, {'content-type':'application/javascript','cache-control':'no-store'}); res.end(worker); return; }
    if (req.url === '/api/owner/session') { res.writeHead(200, {'content-type':'application/json','cache-control':'no-store, private'}); res.end(JSON.stringify({fixture:'private owner session'})); return; }
    res.writeHead(200, {'content-type':'text/html','cache-control':'no-store'}); res.end('<!doctype html><title>Local service-worker fixture</title>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.afterAll(async () => { if (server) await new Promise(resolve => server.close(resolve)); });

test('worker deletes legacy FANGER caches and never caches private API responses', async ({page, context}) => {
  await page.goto(base);
  await page.evaluate(async () => {
    const old = await caches.open('fanger-shell-v2');
    await old.put('/api/owner/session', new Response('old private data'));
    await caches.open('other-app-cache');
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, {once:true}));
  });
  expect(await page.evaluate(() => caches.keys())).toEqual(['other-app-cache']);
  const result = await page.evaluate(async () => (await fetch('/api/owner/session')).json());
  expect(result.fixture).toBe('private owner session');
  expect(await page.evaluate(async () => Boolean(await caches.match('/api/owner/session')))).toBe(false);
  await context.setOffline(true);
  const offline = await page.evaluate(async () => {
    try { await fetch('/api/owner/session'); return 'unexpected response'; }
    catch { return 'network failure'; }
  });
  expect(offline).toBe('network failure');
  await context.setOffline(false);
});

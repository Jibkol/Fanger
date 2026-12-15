// Isolated loopback browser fixture. No credentials, Supabase, external servers or production.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const worker=await readFile(new URL('../../public/sw.js',import.meta.url));
const server=createServer((req,res)=>{
 if(req.url==='/sw.js'){res.writeHead(200,{'content-type':'application/javascript','cache-control':'no-store'});return res.end(worker);}
 if(req.url==='/api/owner/session'){res.writeHead(200,{'content-type':'application/json','cache-control':'no-store, private'});return res.end('{"fixture":true}');}
 res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});res.end('<!doctype html><title>Local fixture</title>');
});
let browser;
try {
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({headless:true,timeout:10000,args:['--disable-dev-shm-usage']});
 const context=await browser.newContext();const page=await context.newPage();page.setDefaultTimeout(10000);
 await page.goto(base);
 await page.evaluate(async()=>{
  const old=await caches.open('fanger-shell-v2');await old.put('/api/owner/session',new Response('old private data'));
  await caches.open('other-app-cache');await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
 });
 await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),null,{timeout:10000});
 assert.deepEqual(await page.evaluate(()=>caches.keys()),['other-app-cache']);
 assert.deepEqual(await page.evaluate(async()=>(await fetch('/api/owner/session')).json()),{fixture:true});
 assert.equal(await page.evaluate(async()=>Boolean(await caches.match('/api/owner/session'))),false);
 await context.setOffline(true);
 assert.equal(await page.evaluate(async()=>{try{await fetch('/api/owner/session');return 'response'}catch{return 'network failure'}}),'network failure');
 await context.close();console.log('PASS: isolated Chromium service worker privacy/offline fixture');
} finally {
 if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}

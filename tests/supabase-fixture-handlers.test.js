import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSyncHandler,makeReadHandler} from '../supabase/functions/_shared/handlers.js';
import {validateBounds} from '../supabase/functions/_shared/cache.js';
const secret='a'.repeat(40), key='secret-never-returned';
const env={FIXTURE_SYNC_SECRET:secret,HIGHLIGHTLY_API_KEY:key,FANGER_FIXTURES_ENABLED:'true'};
const req=(method='POST',token=secret)=>new Request('https://example.test/sync',{method,headers:{authorization:`Bearer ${token}`}});
test('sync rejects wrong method, wrong secret and disabled configuration before invoking runner',async()=>{
 let calls=0;const run=async()=>{calls++;return {status:'success'}};
 const handler=makeSyncHandler({env,client:{},run});
 assert.equal((await handler(req('GET'))).status,405);assert.equal((await handler(req('POST','wrong'))).status,401);
 assert.equal((await makeSyncHandler({env:{...env,FANGER_FIXTURES_ENABLED:'false'},client:{},run})(req())).status,503);assert.equal(calls,0);
});
test('sync forwards secret only to runner and redacts errors',async()=>{
 let seen;const handler=makeSyncHandler({env,client:{},run:async v=>{seen=v.key;throw Error(key)}});
 const r=await handler(req());assert.equal(r.status,503);assert.equal(seen,key);assert.equal((await r.text()).includes(key),false);
});
test('read validates bounds and fails closed for missing or incomplete snapshots',async()=>{
 const h=makeReadHandler({client:{},read:async()=>({ok:false}),validate:validateBounds});
 assert.equal((await h(new Request('https://example.test/read'))).status,400);
 const q='?start=2026-12-10T00%3A00%3A00.000Z&end=2026-12-11T00%3A00%3A00.000Z';
 assert.equal((await h(new Request('https://example.test/read'+q))).status,503);
 assert.equal((await h(new Request('https://example.test/read',{method:'OPTIONS'}))).status,204);
});

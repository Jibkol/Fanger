import test from 'node:test';import assert from 'node:assert/strict';
import {makeFixtureHandler} from '../api/fixtures.js';import {makeSyncHandler} from '../api/fixture-sync.js';import {synchronizeDate} from '../server/fixtures/runtime.js';
const run=async(handler,req)=>{let headers={},body;const res={setHeader:(k,v)=>headers[k]=v,end:x=>body=JSON.parse(x)};await handler(req,res);return {status:res.statusCode,headers,body}};
test('fixture API serves verified snapshots, rejects bad intervals and never leaks store errors',async()=>{
 const h=makeFixtureHandler({getClient:()=>({}),read:async()=>({ok:true,fixtures:[{id:7}],updatedAt:'x',stale:false})});
 const query={start:'2026-12-10T00:00:00.000Z',end:'2026-12-11T00:00:00.000Z'};
 assert.equal((await run(h,{method:'GET',query})).body.fixtures[0].id,7);
 assert.equal((await run(h,{method:'GET',query:{}})).status,400);
 const failing=makeFixtureHandler({getClient:()=>({}),read:async()=>{throw Error('secret')}});assert.deepEqual((await run(failing,{method:'GET',query})).body,{error:'fixtures_unavailable'});
});
test('sync requires secret, rejects invalid date and keeps key server side',async()=>{
 let seen;const handler=makeSyncHandler({env:{FIXTURE_SYNC_SECRET:'abc',HIGHLIGHTLY_API_KEY:'private'},getClient:()=>({}),sync:async x=>{seen=x;return {date:x.date,count:1}}});
 assert.equal((await run(handler,{method:'POST',headers:{},body:{date:'2026-12-10'}})).status,401);
 assert.equal((await run(handler,{method:'POST',headers:{authorization:'Bearer abc'},body:{date:'2026-02-30'}})).status,400);
 const result=await run(handler,{method:'POST',headers:{authorization:'Bearer abc'},body:{date:'2026-12-10'}});assert.equal(result.status,200);assert.equal(seen.key,'private');assert.ok(!JSON.stringify(result).includes('private'));
});
test('sync reserves through database, includes one tracked side, and commits atomically through RPC',async()=>{
 const clubs=Array.from({length:24},(_,i)=>({provider_team_id:i+1,display_name:'club '+i,enabled:true,verified_senior_mens:true}));let calls=[];
 const client={from:()=>({select(){return this},eq(){return this},order:async()=>({data:clubs})}),rpc:async(name,args)=>{calls.push([name,args]);return {data:name==='fixture_start_sync'?'run':name==='fixture_reserve_request'?true:name==='fixture_finish_sync'?1:null}}};
 const row={id:99,date:'2026-12-10T12:00:00Z',homeTeam:{id:1,name:'A'},awayTeam:{id:999,name:'B'},state:{description:'Not started'}};
 const result=await synchronizeDate({client,date:'2026-12-10',key:'x',fetchMatches:async({reserve})=>{assert.equal(await reserve(),true);return {rows:[row]}}});
 assert.equal(result.count,1);assert.equal(calls.find(x=>x[0]==='fixture_finish_sync')[1].p_rows[0].away.id,999);
});
test('unverified mapping blocks before any provider call or job creation',async()=>{
 let calls=0;const client={from:()=>({select(){return this},eq(){return this},order:async()=>({data:[{provider_team_id:1,verified_senior_mens:false}]})}),rpc:async()=>{calls++;return {data:true}}};
 await assert.rejects(synchronizeDate({client,date:'2026-12-10',fetchMatches:async()=>{calls++}}),/mapping_unverified/);assert.equal(calls,0);
});
test('malformed relevant fixture fails run and never marks coverage',async()=>{
 const clubs=Array.from({length:24},(_,i)=>({provider_team_id:i+1,display_name:'club '+i,enabled:true,verified_senior_mens:true}));let calls=[];
 const client={from:()=>({select(){return this},eq(){return this},order:async()=>({data:clubs})}),rpc:async(name,args)=>{calls.push([name,args]);return {data:name==='fixture_start_sync'?'run':true}}};
 await assert.rejects(synchronizeDate({client,date:'2026-12-10',fetchMatches:async()=>({rows:[{id:3,homeTeam:{id:1},awayTeam:{id:2},date:'invalid'}]})}),{code:'invalid_fixture'});
 assert.ok(calls.some(x=>x[0]==='fixture_fail_sync'));assert.ok(!calls.some(x=>x[0]==='fixture_finish_sync'));
});

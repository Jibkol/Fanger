import test from 'node:test';import assert from 'node:assert/strict';
import {synchronizeDate} from '../supabase/functions/_shared/runtime.js';import {REQUIRED_TRACKED_CLUBS} from '../supabase/functions/_shared/tracked-clubs.js';
const clubs=REQUIRED_TRACKED_CLUBS.map((name,i)=>({provider_team_id:i+1,display_name:name,verified_senior_mens:true,enabled:true}));
function client({deny=false}={}){const calls=[];return {calls,from(){return {select(){return this},eq(){return this},order:async()=>({data:clubs,error:null})}},rpc:async(name,args)=>{calls.push([name,args]);return {data:name==='fixture_start_sync'?'run':name==='fixture_reserve_request'?!deny:name==='fixture_finish_sync'?0:null,error:null}}}}
test('edge shared runtime reserves quota and commits coverage only on full success',async()=>{const c=client();const out=await synchronizeDate({client:c,date:'2026-12-10',key:'test',fetchMatches:async({reserve})=>{assert.equal(await reserve(),true);return {rows:[]}}});assert.equal(out.count,0);assert.deepEqual(c.calls.map(x=>x[0]),['fixture_start_sync','fixture_reserve_request','fixture_finish_sync'])});
test('quota failure marks run failed and never commits',async()=>{const c=client({deny:true});await assert.rejects(synchronizeDate({client:c,date:'2026-12-10',key:'test',fetchMatches:async({reserve})=>{if(!await reserve())throw Object.assign(Error('quota'),{code:'quota'})}}));assert.deepEqual(c.calls.map(x=>x[0]),['fixture_start_sync','fixture_reserve_request','fixture_fail_sync'])});

test('edge provider paginates and reserves before each real fetch',async()=>{
 const {fetchAllPages}=await import('../supabase/functions/_shared/provider.js');let reserved=0,requests=0;
 const fetchImpl=async url=>{requests++;assert.equal(reserved,requests);const offset=Number(new URL(url).searchParams.get('offset'));return new Response(JSON.stringify({data:offset===0?[{id:1},{id:2}]:[{id:3}],pagination:{offset,limit:2,totalCount:3}}),{status:200,headers:{'content-type':'application/json'}})};
 const result=await fetchAllPages({endpoint:'matches',key:'not-a-real-key',limit:2,reserve:async()=>{reserved++;return true},fetchImpl});
 assert.equal(result.rows.length,3);assert.equal(requests,2);
});
test('edge provider stops without a request when quota is exhausted',async()=>{
 const {fetchAllPages}=await import('../supabase/functions/_shared/provider.js');let calls=0;
 await assert.rejects(fetchAllPages({endpoint:'matches',key:'not-a-real-key',reserve:async()=>false,fetchImpl:async()=>{calls++}}),e=>e.code==='quota');assert.equal(calls,0);
});
test('edge sync fails closed for unverified club mappings before fetching',async()=>{
 let fetched=false;const c=client();c.from=()=>({select(){return this},eq(){return this},order:async()=>({data:clubs.slice(0,23),error:null})});
 await assert.rejects(synchronizeDate({client:c,date:'2026-12-10',key:'not-a-real-key',fetchMatches:async()=>{fetched=true}}),/mapping_unverified/);assert.equal(fetched,false);assert.deepEqual(c.calls,[]);
});
test('edge provider rejects oversized upstream bodies without exposing content',async()=>{
 const {fetchHighlightlyPage}=await import('../supabase/functions/_shared/provider.js');
 const fetchImpl=async()=>new Response('private payload',{status:200,headers:{'content-length':String(3*1024*1024)}});
 await assert.rejects(fetchHighlightlyPage({endpoint:'matches',key:'not-a-real-key',fetchImpl}),e=>e.code==='provider_error'&&!e.message.includes('private payload'));
});

test('24 unrelated or duplicated club names cannot certify product coverage',async()=>{
 for(const bad of [[...clubs.slice(0,23),{...clubs[23],display_name:'Unrelated club'}],[...clubs.slice(0,23),{...clubs[23],display_name:clubs[0].display_name}]]){
  let fetched=false;const c=client();c.from=()=>({select(){return this},eq(){return this},order:async()=>({data:bad,error:null})});
  await assert.rejects(synchronizeDate({client:c,date:'2026-12-10',key:'not-a-real-key',fetchMatches:async()=>{fetched=true}}),/mapping_unverified/);assert.equal(fetched,false);assert.deepEqual(c.calls,[]);
 }
});

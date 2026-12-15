import test from 'node:test';import assert from 'node:assert/strict';import {createHandler} from '../cloudflare/chat/worker.js';
const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',session='33333333-3333-4333-8333-333333333333',msg='44444444-4444-4444-8444-444444444444';
const env={SUPABASE_PUBLISHABLE_KEY:'publishable',ALLOWED_ORIGINS:'https://staging.example'};
const req=(origin='https://staging.example',body={sessionId:session,clientMessageId:msg,body:'Hello'})=>new Request('https://worker.example/v1/messages',{method:'POST',headers:{origin,authorization:'Bearer test.token.sig','content-type':'application/json'},body:JSON.stringify(body)});
function backend({room=true,save=true}={}){let calls=[];return {calls,fetch:async(url,options)=>{calls.push({url,options});if(url.includes('/auth/v1/user'))return Response.json({id:uid});if(url.includes('/chat_sessions?'))return Response.json(room?[{id:session,participant_a:uid,participant_b:other,status:'active',expires_at:'2099-01-01T00:00:00Z'}]:[]);if(url.includes('/rpc/'))return save?Response.json({session_id:session,sender_id:uid,client_message_id:msg,body:'Hello'}):new Response('',{status:500});throw Error('unexpected')}}}
test('authenticated member sends using server RPC and receives confirmed message',async()=>{const b=backend(),r=await createHandler(b.fetch)(req(),env);assert.equal(r.status,200);assert.equal(b.calls.length,3);assert.match(b.calls[2].url,/rpc\/send_fanger_message/);assert.equal((await r.json()).message.body,'Hello')});
test('outsider never reaches send RPC',async()=>{const b=backend({room:false}),r=await createHandler(b.fetch)(req(),env);assert.equal(r.status,403);assert.equal(b.calls.length,2)});
test('rejects unapproved origin and malformed messages before backend',async()=>{const b=backend();assert.equal((await createHandler(b.fetch)(req('https://evil.example'),env)).status,403);assert.equal((await createHandler(b.fetch)(req('https://staging.example',{sessionId:session,clientMessageId:msg,body:'   '}),env)).status,400);assert.equal(b.calls.length,0)});
test('does not claim a message was saved when RPC fails',async()=>{const b=backend({save:false}),r=await createHandler(b.fetch)(req(),env);assert.equal(r.status,502);assert.equal((await r.json()).error,'message_not_confirmed')});

test('websocket router requires valid origin, room id and upgrade',async()=>{
 const {createRouter}=await import('../cloudflare/chat/worker.js');let forwarded=0;const bindings={...env,CHAT_ROOMS:{idFromName:id=>id,get:id=>({fetch:async()=>{forwarded++;return new Response('forwarded')}})}};const route=createRouter();
 const make=(origin,id=session)=>new Request('https://worker.example/v1/rooms/'+id,{headers:{origin,upgrade:'websocket'}});
 assert.equal((await route(make('https://evil.example'),bindings)).status,403);
 assert.equal((await route(make('https://staging.example','wrong'),bindings)).status,400);
 assert.equal((await route(make('https://staging.example'),bindings)).status,200);assert.equal(forwarded,1);
});

test('accepts a single-row RPC array and rejects ambiguous arrays',async()=>{
 for(const [payload,expected] of [[[{session_id:session,sender_id:uid,client_message_id:msg,body:'Hello'}],200],[[],502],[[{session_id:session},{session_id:session}],502]]){
  const b=backend();const fetchImpl=async(url,opts)=>url.includes('/rpc/')?Response.json(payload):b.fetch(url,opts);
  assert.equal((await createHandler(fetchImpl)(req(),env)).status,expected);
 }
});

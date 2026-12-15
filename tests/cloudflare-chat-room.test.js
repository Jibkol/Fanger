import test from 'node:test';import assert from 'node:assert/strict';import {RoomProtocol} from '../cloudflare/chat/room.js';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',s='33333333-3333-4333-8333-333333333333',m='44444444-4444-4444-8444-444444444444';
const room={id:s,participant_a:a,participant_b:b,status:'active',expires_at:'2099-01-01T00:00:00Z'};
function backend(){let active=true,saves=0;return {end(){active=false},saves:()=>saves,fetch:async(url,opts={})=>{let id=opts.headers?.authorization?.includes('tokenA')?a:b;if(url.includes('/auth/v1/user'))return Response.json({id});if(url.includes('/chat_sessions?'))return Response.json(active?[room]:[]);if(url.includes('/rpc/')){saves++;return Response.json({id:m,session_id:s,sender_id:id,client_message_id:m,body:'Hi'})}throw Error('unexpected')}}}
function socket(){return {sent:[],closed:false,send(x){this.sent.push(JSON.parse(x))},close(){this.closed=true}}}
function setup(){let db=backend(),p=new RoomProtocol({env:{SUPABASE_PUBLISHABLE_KEY:'public'},fetchImpl:db.fetch,now:()=>1000}),x=socket(),y=socket();return {db,p,x,y}}
const auth=(p,x,token)=>p.message(x,JSON.stringify({type:'authenticate',sessionId:s,token}));
test('two authenticated members receive a persisted message',async()=>{const {db,p,x,y}=setup();await auth(p,x,'tokenA');await auth(p,y,'tokenB');await p.message(x,JSON.stringify({type:'send',clientMessageId:m,body:'Hi'}));assert.equal(db.saves(),1);assert.equal(x.sent.at(-1).type,'message');assert.equal(y.sent.at(-1).message.body,'Hi')});
test('unauthenticated sender is closed without persistence',async()=>{const {db,p,x}=setup();await p.message(x,JSON.stringify({type:'send',clientMessageId:m,body:'Hi'}));assert.equal(x.closed,true);assert.equal(db.saves(),0)});
test('expired or ended room cannot persist or receive',async()=>{const {db,p,x,y}=setup();await auth(p,x,'tokenA');await auth(p,y,'tokenB');db.end();await p.message(x,JSON.stringify({type:'send',clientMessageId:m,body:'Hi'}));assert.equal(db.saves(),0);assert.equal(y.sent.length,1)});
test('rejects oversized messages and limits bursts',async()=>{const {db,p,x}=setup();await auth(p,x,'tokenA');await p.message(x,JSON.stringify({type:'send',clientMessageId:m,body:'Hi'}));await p.message(x,JSON.stringify({type:'send',clientMessageId:m,body:'Hi'}));assert.equal(db.saves(),1);assert.equal(x.sent.at(-1).error,'rate_limited');await p.message(x,'a'.repeat(9000));assert.equal(x.closed,true)});

test('revoked recipient does not receive later message and sender receives warning',async()=>{
 const db=backend();let revokeB=false;
 const proxy=async(url,opts={})=>{if(revokeB&&url.includes('/auth/v1/user')&&opts.headers?.authorization?.includes('tokenB'))return new Response('',{status:401});return db.fetch(url,opts)};
 const p=new RoomProtocol({env:{SUPABASE_PUBLISHABLE_KEY:'public'},fetchImpl:proxy,now:()=>1000}),x=socket(),y=socket();
 await auth(p,x,'tokenA');await auth(p,y,'tokenB');revokeB=true;
 await p.message(x,JSON.stringify({type:'send',clientMessageId:m,body:'Hi'}));
 assert.equal(y.closed,true);assert.equal(y.sent.length,1);assert.equal(x.sent.at(-1).warning,'partial_delivery');
});

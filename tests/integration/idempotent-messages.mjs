// Local in-memory PGlite only; no database URL or network server accepted.
import {readFile} from 'node:fs/promises'; import {pathToFileURL} from 'node:url'; import path from 'node:path'; import assert from 'node:assert/strict';
const root=process.env.PGLITE_ROOT; if(!root || !path.isAbsolute(root))throw Error('PGLITE_ROOT required');
const {PGlite}=await import(pathToFileURL(path.join(root,'dist/index.js'))); const {pgcrypto}=await import(pathToFileURL(path.join(root,'dist/contrib/pgcrypto.js')));
const db=new PGlite({extensions:{pgcrypto}});let passed=0,failed=0;
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',C='00000000-0000-4000-8000-000000000003',R='10000000-0000-4000-8000-000000000001',K='20000000-0000-4000-8000-000000000001';
const as=async(user,sql)=>{await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false)`);try{return (await db.query(sql)).rows}finally{await db.exec('reset role')}};
async function check(name,fn){try{await fn();console.log('PASS',name);passed++}catch(e){console.error('FAIL',name,e.message);failed++}}
try{
 await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$; grant usage on schema auth to anon,authenticated,service_role; grant execute on all functions in schema auth to anon,authenticated,service_role; create publication supabase_realtime;`);
 for(const f of ['20261210162026_initial_fanger_schema.sql','20261210162356_matchmaking_and_realtime.sql','20261210170000_chat_match_client_rpcs.sql','20261210180000_owner_club_goat_aggregate.sql','20261211120000_chat_interactions.sql'])await db.exec(await readFile(new URL(`../../supabase/migrations/${f}`,import.meta.url),'utf8'));
 await db.exec(`grant usage on schema public to authenticated,anon; grant all on all tables in schema public to authenticated,anon; insert into auth.users values ('${A}'),('${B}'),('${C}'); insert into public.chat_sessions(id,participant_a,participant_b) values ('${R}','${A}','${B}');`);
 // The candidate is applied only to this disposable in-memory PGlite instance.
 // Do not run without authorization; this is not actual PostgreSQL or Supabase.
 await db.exec(await readFile(new URL('../../supabase/migrations/20261212150000_secure_message_rpc.sql',import.meta.url),'utf8')); 
 const send=(u,key=K,body='hello',reply='null')=>as(u,`select (public.send_fanger_message('${R}','${key}','${body}',${reply})).*`);
 await check('participant sends persisted message',async()=>{const out=await send(A);assert.equal(out[0].body,'hello');assert.equal(out[0].sender_id,A)});
 await check('same-key retry returns same message without duplicate',async()=>{const x=await send(A),y=await send(A);assert.equal(x[0].id,y[0].id);assert.equal((await db.query('select count(*)::int n from public.chat_messages')).rows[0].n,1)});
 await check('key reuse with changed body is rejected',async()=>assert.rejects(send(A,K,'different'),/Idempotency key already used/));
 await check('outsider is denied',async()=>assert.rejects(send(C),/Conversation not found/));
 await check('other participant can read message',async()=>{assert.equal((await as(B,'select body from public.chat_messages'))[0].body,'hello')});
 await check('outsider cannot read message',async()=>assert.equal((await as(C,'select body from public.chat_messages')).length,0));
 await check('direct insert cannot forge metadata',async()=>assert.rejects(as(A,`insert into public.chat_messages(session_id,sender_id,body,created_at) values('${R}','${A}','bad',now())`),/permission denied/));
 await check('invalid reply denied',async()=>assert.rejects(send(B,'20000000-0000-4000-8000-000000000002','reply',`'20000000-0000-4000-8000-000000000099'`),/Invalid reply target/));
 await check('empty message rejected',async()=>assert.rejects(send(A,'20000000-0000-4000-8000-000000000003',' '),/Invalid message/));
 await check('both participants see their session and outsider sees none',async()=>{
   for(const user of [A,B])assert.equal((await as(user,`select id from public.chat_sessions where id='${R}'`)).length,1);
   assert.equal((await as(C,`select id from public.chat_sessions where id='${R}'`)).length,0);
 });
 await check('outsider cannot terminate a room',async()=>{
   const result=await as(C,`select public.end_fanger_match('${R}') as ended`);assert.equal(result[0].ended,false);
   assert.equal((await db.query(`select status from public.chat_sessions where id='${R}'`)).rows[0].status,'active');
 });
 await check('client cannot update or delete another participant message',async()=>{
   await assert.rejects(as(B,`update public.chat_messages set body='tampered' where session_id='${R}'`),/permission denied/);
   await assert.rejects(as(B,`delete from public.chat_messages where session_id='${R}'`),/permission denied/);
   const r=(await db.query(`select body from public.chat_messages where session_id='${R}'`)).rows;
   assert.equal(r.length,1);assert.equal(r[0].body,'hello');
 });
 await check('nonparticipant cannot send using forged room identifier',async()=>assert.rejects(as(C,`select public.send_fanger_message('10000000-0000-4000-8000-000000000099','${K}','hello',null)`),/Conversation not found/));
 await check('anon database role cannot execute protected send RPC',async()=>{
   await db.exec('set role anon');
   try {await assert.rejects(db.query(`select public.send_fanger_message('${R}','${K}','hello',null)`),/permission denied/);}finally{await db.exec('reset role');}
 });
 await check('blank and oversized messages rejected',async()=>{
   await assert.rejects(send(A,'20000000-0000-4000-8000-000000000004','a'.repeat(2001)),/Invalid message/);
   await assert.rejects(send(A,'20000000-0000-4000-8000-000000000005','   '),/Invalid message/);
 });
 await check('returned timestamps are server owned and expire after 24 hours',async()=>{
   const x=(await send(A))[0]; assert.ok(x.created_at && x.expires_at);
   assert.equal(new Date(x.expires_at)-new Date(x.created_at),24*60*60*1000);
 });
 await check('new and duplicate sends rejected after room ends',async()=>{
   await db.exec(`update public.chat_sessions set status='ended' where id='${R}'`);
   await assert.rejects(send(A,'20000000-0000-4000-8000-000000000006'),/not active/);
   await assert.rejects(send(A),/not active/);
 });
 await check('reported room rejects sends',async()=>{
   await db.exec(`update public.chat_sessions set status='reported' where id='${R}'`);
   await assert.rejects(send(B,'20000000-0000-4000-8000-000000000007'),/not active/);
 });
}catch(e){failed++;console.error('HARNESS ERROR',e.message)}finally{await db.close()}
console.log(`RESULT ${passed} passed ${failed} failed`);if(failed)process.exitCode=1;

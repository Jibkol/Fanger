// Disposable in-memory PostgreSQL-compatible PGlite only. NEVER accepts a DB URL.
// Install separately: npm install --prefix /tmp/fanger-pglite --no-save --ignore-scripts @electric-sql/pglite@0.6.3
// PGLITE_ROOT=/tmp/fanger-pglite/node_modules/@electric-sql/pglite node tests/integration/retention-policy.mjs
// Simulates the staging chat-retention policy end to end and rolls nothing into any real database.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root=process.env.PGLITE_ROOT;
if (!root || !path.isAbsolute(root)) throw new Error('Set PGLITE_ROOT to an absolute local PGlite package path. No database URLs accepted.');
const {PGlite}=await import(pathToFileURL(path.join(root,'dist/index.js')));
const {pgcrypto}=await import(pathToFileURL(path.join(root,'dist/contrib/pgcrypto.js')));
const db=new PGlite({extensions:{pgcrypto}});
let passed=0, failed=0;
async function check(name,fn){ try{ await fn(); passed++; console.log('PASS',name); }catch(e){failed++;console.error('FAIL',name,e.message);} }
const rows=async sql=>(await db.query(sql)).rows;
const as=async(user,sql)=>{await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false)`);try{return await db.query(sql)}finally{await db.exec('reset role')}};
const A='00000000-0000-4000-8000-000000000001', B='00000000-0000-4000-8000-000000000002', C='00000000-0000-4000-8000-000000000003', D='00000000-0000-4000-8000-000000000004';
const S1='10000000-0000-4000-8000-000000000001', S2='10000000-0000-4000-8000-000000000002', S3='10000000-0000-4000-8000-000000000003';
try {
 await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$; grant usage on schema auth to authenticated,anon,service_role; grant execute on all functions in schema auth to authenticated,anon,service_role; create publication supabase_realtime;`);
 for(const file of ['20261214083422_fanger_staging_profile_foundation.sql','20261214083952_fanger_staging_chat_tables_foundation.sql','20261214084017_fanger_staging_secure_send_foundation.sql','20261214103122_fanger_staging_chat_controls.sql','20261214143748_fanger_staging_safety_reporting.sql']){
   await db.exec(await readFile(new URL(`../../supabase/staging-applied/${file}`,import.meta.url),'utf8')); console.log('APPLIED IN MEMORY',file);
 }
 await db.exec('grant usage on schema public to anon,authenticated,service_role; grant all privileges on all tables in schema public to anon,authenticated,service_role;');
 await db.exec(`insert into auth.users(id) values ('${A}'),('${B}'),('${C}'),('${D}'); insert into public.profiles(user_id,nickname,primary_club,favourite_player) values ('${A}','A','Arsenal','P'),('${B}','B','Chelsea','P'),('${C}','C','Barcelona','P'),('${D}','D','Madrid','P');`);
 await db.exec(`insert into public.chat_sessions(id,participant_a,participant_b) values ('${S1}','${A}','${B}'),('${S2}','${C}','${D}'),('${S3}','${A}','${B}'); insert into public.chat_messages(id,session_id,sender_id,body) values ('20000000-0000-4000-8000-000000000001','${S1}','${A}','keep-me-until-end'),('20000000-0000-4000-8000-000000000002','${S2}','${C}','private-two'),('20000000-0000-4000-8000-000000000003','${S3}','${A}','backstop-msg');`);
 await db.exec(await readFile(new URL('../../supabase/staging-applied/20261215090000_fanger_staging_chat_retention.sql',import.meta.url),'utf8')); console.log('APPLIED IN MEMORY retention');

 await check('end schedules deletion 30 minutes after the chat ends',async()=>{
   const r=await as(A,`select public.end_fanger_match('${S1}')`);
   assert.equal(r.rows[0].end_fanger_match,true);
   const s=(await rows(`select status,extract(epoch from(expires_at-now()))/60 as mins from public.chat_sessions where id='${S1}'`))[0];
   assert.equal(s.status,'ended');
   assert.ok(s.mins>29&&s.mins<31,`expected ~30 minutes, got ${s.mins}`);
 });
 await check('ended conversation is still recoverable inside the 30-minute window',async()=>{
   const r=await as(A,`select body from public.chat_messages where session_id='${S1}'`);
   assert.equal(r.rows.length,1);
 });
 await check('outsider cannot end someone else’s chat',async()=>{
   const r=await as(C,`select public.end_fanger_match('${S3}')`);
   assert.equal(r.rows[0].end_fanger_match,false,'outsider gets no effect');
   assert.equal((await rows(`select status from public.chat_sessions where id='${S3}'`))[0].status,'active');
 });
 await check('report ends the chat with the same 30-minute window and survives session deletion',async()=>{
   const r=await as(C,`select public.submit_fanger_report('${S2}','harassment','abuse in chat')`);
   assert.equal(r.rows[0].submit_fanger_report,'submitted');
   const s=(await rows(`select status,extract(epoch from(expires_at-now()))/60 as mins from public.chat_sessions where id='${S2}'`))[0];
   assert.equal(s.status,'reported');
   assert.ok(s.mins>29&&s.mins<31,`expected ~30 minutes, got ${s.mins}`);
 });
 await check('purge removes ended sessions past the window and their messages, keeps live ones',async()=>{
   await db.exec(`update public.chat_sessions set created_at=now()-interval '2 days',expires_at=now()-interval '1 minute' where id in ('${S1}','${S2}')`);
   const p=(await rows('select * from public.purge_expired_fanger_data()'))[0];
   assert.equal(p.deleted_sessions,2);
   assert.equal((await rows(`select count(*)::int as n from public.chat_messages where session_id in ('${S1}','${S2}')`))[0].n,0,'ended conversations and their messages are gone');
   assert.equal((await rows(`select count(*)::int as n from public.chat_messages where session_id='${S3}'`))[0].n,1,'active session message must survive');
 });
 await check('safety report survives conversation deletion',async()=>{
   const r=(await rows(`select session_id,reported_user_id,category from public.safety_reports`))[0];
   assert.equal(r.session_id,null,'session link is cleared, report row remains');
   assert.equal(r.category,'harassment');
 });
 await check('24-hour backstop purges messages of never-ended chats',async()=>{
   await db.exec(`update public.chat_messages set expires_at=now()-interval '1 minute' where session_id='${S3}'`);
   const p=(await rows('select deleted_messages from public.purge_expired_fanger_data()'))[0];
   assert.ok(Number(p.deleted_messages)>=1);
 });
 await check('reports are kept until their 90-day window closes',async()=>{
   assert.equal((await rows('select count(*)::int as n from public.safety_reports'))[0].n,1);
   await db.exec(`update public.safety_reports set expires_at=now()-interval '1 day'`);
   await db.exec('select public.purge_expired_fanger_data()');
   assert.equal((await rows('select count(*)::int as n from public.safety_reports'))[0].n,0,'expired report is purged after 90 days');
 });
 await check('purge is not callable by anonymous or authenticated users',async()=>{
   await assert.rejects(as(A,'select * from public.purge_expired_fanger_data()'));
   await db.exec('set role anon'); try{ await assert.rejects(db.query('select * from public.purge_expired_fanger_data()')); } finally { await db.exec('reset role'); }
 });
 console.log(`\n${passed} passed, ${failed} failed`);
 if(failed) process.exitCode=1;
} finally { await db.close(); }

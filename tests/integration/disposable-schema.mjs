// Disposable in-memory PostgreSQL-compatible PGlite only. NEVER accepts a DB URL.
// Install separately: npm install --prefix /tmp/fanger-pglite --no-save --ignore-scripts @electric-sql/pglite@0.6.3
// PGLITE_ROOT=/tmp/fanger-pglite/node_modules/@electric-sql/pglite node tests/integration/disposable-schema.mjs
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
try {
 await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$; grant usage on schema auth to authenticated,anon,service_role; grant execute on all functions in schema auth to authenticated,anon,service_role; create publication supabase_realtime;`);
 for(const file of ['20261210162026_initial_fanger_schema.sql','20261210162356_matchmaking_and_realtime.sql','20261210170000_chat_match_client_rpcs.sql','20261210180000_owner_club_goat_aggregate.sql','20261211120000_chat_interactions.sql']){
   await db.exec(await readFile(new URL(`../../supabase/migrations/${file}`,import.meta.url),'utf8')); console.log('APPLIED IN MEMORY',file);
 }
 // Simulate relevant broad connected grant conditions, not an exact Supabase clone.
 await db.exec('grant usage on schema public to anon,authenticated,service_role; grant all privileges on all tables in schema public to anon,authenticated,service_role;');
 await db.exec(`insert into auth.users(id) values ('${A}'),('${B}'),('${C}'),('${D}'); insert into public.profiles(user_id,nickname,primary_club,favourite_player) values ('${A}','A','Arsenal','P'),('${B}','B','Chelsea','P'),('${C}','C','Barcelona','P'),('${D}','D','Madrid','P'); insert into public.chat_sessions(id,participant_a,participant_b) values ('10000000-0000-4000-8000-000000000001','${A}','${B}'),('10000000-0000-4000-8000-000000000002','${C}','${D}'); insert into public.chat_messages(id,session_id,sender_id,body) values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','${A}','hello'),('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','${C}','private');`);
 await check('participant can read own room but not another room',async()=>{const r=await as(A,'select body from public.chat_messages order by body');assert.deepEqual(r.rows.map(x=>x.body),['hello']);});
 await check('profile RLS hides other profiles',async()=>{const r=await as(A,'select nickname from public.profiles order by nickname');assert.deepEqual(r.rows.map(x=>x.nickname),['A']);});
 await check('participant cannot forge another sender',async()=>{await assert.rejects(as(A,`insert into public.chat_messages(session_id,sender_id,body) values ('10000000-0000-4000-8000-000000000001','${B}','forged')`));});
 await check('participant cannot reply to another room',async()=>{await assert.rejects(as(A,`insert into public.chat_messages(session_id,sender_id,body,reply_to_message_id) values ('10000000-0000-4000-8000-000000000001','${A}','forged','20000000-0000-4000-8000-000000000002')`));});
 await check('outsider cannot react to message',async()=>{await assert.rejects(as(C,`select public.set_fanger_reaction('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','⚽')`));});
 await check('participant reaction can be set changed and removed',async()=>{for(const e of ["'⚽'","'🔥'",'null'])await as(A,`select public.set_fanger_reaction('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',${e})`);assert.equal((await rows('select count(*)::int n from public.chat_message_reactions'))[0].n,0);});
 await check('outsider cannot submit report on another room',async()=>{await assert.rejects(as(C,`select public.submit_fanger_report('10000000-0000-4000-8000-000000000001','spam',null)`));});
 await check('participant report associates both users and closes room',async()=>{const r=await as(A,`select public.submit_fanger_report('10000000-0000-4000-8000-000000000001','spam',null) result`);assert.equal(r.rows[0].result,'submitted');const out=await rows('select reporter_id,reported_user_id from public.safety_reports');assert.equal(out[0].reporter_id,A);assert.equal(out[0].reported_user_id,B);});
 await check('connected-like broad grants include truncate',async()=>{assert.equal((await rows("select has_table_privilege('authenticated','public.chat_messages','TRUNCATE') p"))[0].p,true)});
 // The guarded grants proposal depends on the separately UNVERIFIED send candidate.
 // Execute it only in this isolated PGlite database, never against a remote server.
 await db.exec(await readFile(new URL('../../supabase/migrations/20261212150000_secure_message_rpc.sql',import.meta.url),'utf8'));
 // Include a pre-existing column grant: table-level REVOKE alone must not be assumed sufficient.
 await db.exec('grant insert (id, created_at, expires_at) on public.chat_messages to authenticated');
 // The guard is removed in memory only. The source draft remains deliberately non-executable.
 let draft=await readFile(new URL('../../supabase/drafts/20261212120000_grants_and_message_metadata.DRAFT.sql',import.meta.url),'utf8');
 const guard="do $$ begin raise exception 'UNREVIEWED DRAFT: do not execute'; end $$;";
 if(!draft.includes(guard))throw new Error('Draft guard missing');
 await db.exec(draft.replace(guard,'-- guard removed in isolated memory test only'));
 await check('draft revokes direct TRUNCATE for authenticated and anon in this simulated role graph',async()=>{for(const role of ['authenticated','anon'])assert.equal((await rows(`select has_table_privilege('${role}','public.chat_messages','TRUNCATE') p`))[0].p,false)});
 await check('draft denies forged message timestamps',async()=>{await assert.rejects(as(C,`insert into public.chat_messages(session_id,sender_id,body,created_at) values ('10000000-0000-4000-8000-000000000002','${C}','x',now())`));});
 await check('draft denies all direct message inserts even for a participant',async()=>{await assert.rejects(as(C,`insert into public.chat_messages(session_id,sender_id,body) values ('10000000-0000-4000-8000-000000000002','${C}','normal')`));});
 await check('all eight tables deny dangerous privileges to both client roles',async()=>{
   for(const role of ['anon','authenticated']) for(const table of ['profiles','chat_sessions','chat_messages','match_queue','safety_reports','owner_roles','owner_audit_log','chat_message_reactions']) for(const privilege of ['TRUNCATE','REFERENCES','TRIGGER'])
     assert.equal((await rows(`select has_table_privilege('${role}','public.${table}','${privilege}') p`))[0].p,false,`${role} ${table} ${privilege}`);
 });
 await check('explicit pre-existing column grants are removed',async()=>{for(const role of ['authenticated','anon'])for(const col of ['id','created_at','expires_at'])assert.equal((await rows(`select has_column_privilege('${role}','public.chat_messages','${col}','INSERT') p`))[0].p,false);});
 await check('inherited TRUNCATE causes the draft transaction to abort',async()=>{
   await db.exec('create role inherited_bad nologin; grant truncate on public.chat_messages to inherited_bad; grant inherited_bad to authenticated');
   try { await assert.rejects(db.exec(draft.replace(guard,'-- guard removed in isolated memory test only')),/Unexpected effective TRUNCATE/); }
   finally { await db.exec('rollback; revoke inherited_bad from authenticated; revoke truncate on public.chat_messages from inherited_bad; drop role inherited_bad'); }
 });
 await check('inherited timestamp INSERT causes the draft transaction to abort',async()=>{
   await db.exec('create role inherited_column nologin; grant insert (created_at) on public.chat_messages to inherited_column; grant inherited_column to authenticated');
   try { await assert.rejects(db.exec(draft.replace(guard,'-- guard removed in isolated memory test only')),/Unexpected effective INSERT/); }
   finally { await db.exec('rollback; revoke inherited_column from authenticated; revoke insert (created_at) on public.chat_messages from inherited_column; drop role inherited_column'); }
 });
} catch(e){failed++;console.error('HARNESS ERROR',e.message);}
finally{await db.close();}
console.log(`RESULT ${passed} passed ${failed} failed; disposable PGlite, no live services`);
if(failed)process.exitCode=1;

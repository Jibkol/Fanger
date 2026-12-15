import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';import {PGlite} from '/tmp/fanger-pglite/node_modules/@electric-sql/pglite/dist/index.js';
const db=new PGlite();try{
 await db.exec("create role anon;create role authenticated;create schema auth; create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;create table public.chat_sessions(id uuid primary key,participant_a uuid,participant_b uuid,status text default 'active',ended_at timestamptz);");
 await db.exec(await readFile('supabase/staging-applied/20261214143748_fanger_staging_safety_reporting.sql','utf8'));
 const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333',r='44444444-4444-4444-8444-444444444444';
 await db.exec(`insert into auth.users values ('${a}'),('${b}'),('${c}');insert into public.chat_sessions(id,participant_a,participant_b) values ('${r}','${a}','${b}')`);
 await db.exec(`select set_config('request.jwt.claim.sub','${c}',false);set role authenticated`);
 await assert.rejects(db.query(`select public.submit_fanger_report('${r}','spam',null)`));
 await db.exec(`reset role;select set_config('request.jwt.claim.sub','${a}',false);set role authenticated`);
 const result=await db.query(`select public.submit_fanger_report('${r}','hate_speech','test') status`);assert.equal(result.rows[0].status,'submitted');
 const repeated=await db.query(`select public.submit_fanger_report('${r}','spam',null) status`);assert.equal(repeated.rows[0].status,'already_submitted');
 await assert.rejects(db.query('select * from public.safety_reports'));
 await db.exec('reset role');const state=await db.query(`select status from public.chat_sessions where id='${r}'`);assert.equal(state.rows[0].status,'reported');console.log('PASS outsider rejected; participant report, idempotency, privacy and chat closure');
}finally{await db.close()}

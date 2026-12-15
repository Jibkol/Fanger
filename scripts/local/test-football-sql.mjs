// Local-only PostgreSQL integration test. Never connect to a remote server.
import {execFile,execFileSync,spawn} from 'node:child_process';import {promisify} from 'node:util';import {readFileSync} from 'node:fs';import {randomBytes} from 'node:crypto';
const execFileAsync=promisify(execFile);
const socket=process.env.FANGER_LOCAL_PG_SOCKET;
if(socket!=='/home/user/.cache/fanger-pg')throw Error('Local test socket not configured');
const db='fanger_test_'+randomBytes(6).toString('hex');
const now=new Date(),day=now.toISOString().slice(0,10),nextDay=new Date(now.getTime()+86400000).toISOString().slice(0,10),kickoff=now.toISOString(),nextKickoff=new Date(now.getTime()+86400000).toISOString();
function sql(database,text){return execFileSync('psql',['-X','-q','-v','ON_ERROR_STOP=1','-h',socket,'-d',database],{input:text,encoding:'utf8',stdio:['pipe','pipe','pipe']})}
try{
 sql('postgres',`create database ${db};`);
 sql(db,`do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if; if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if; end $$;
 create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,service_role; grant execute on function auth.uid() to authenticated,service_role;
 create table public.chat_sessions(id uuid primary key,participant_a uuid not null references auth.users(id),participant_b uuid not null references auth.users(id),status text not null,expires_at timestamptz not null); alter table public.chat_sessions enable row level security;`);
 for(const file of ['20261215100000_fixture_runtime.DRAFT.sql','20261215110000_football_community.DRAFT.sql','20261216100000_chat_restore_and_group_state.DRAFT.sql']){
  let content=readFileSync(new URL('../../supabase/drafts/'+file,import.meta.url),'utf8');
  const guard=/do \$\$ begin raise exception 'UNVERIFIED [^']+'; end \$\$;/;
  if(!guard.test(content))throw Error('Missing guard: '+file);
  sql(db,content.replace(guard,''));
 }
 sql(db,`insert into auth.users values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
 insert into public.fixture_quota_window(id,starts_at,ends_at,request_limit,paused) values(true,now()-interval '1 day',now()+interval '1 day',2,false);
 set role service_role;
 do $$ declare run_id uuid; begin
  if not public.fixture_reserve_request() or not public.fixture_reserve_request() or public.fixture_reserve_request() then raise exception 'quota failed'; end if;
  run_id:=public.fixture_start_sync('${day}');
  perform public.fixture_finish_sync(run_id,'[{"id":1,"status":"scheduled","kickoff":"${kickoff}","home":{"id":2,"name":"A"},"away":{"id":3,"name":"B"},"competition":{"id":4}}]'::jsonb,'v1');
 end $$;
 reset role;
 do $$ begin if (select count(*) from public.football_groups)<>1 then raise exception 'room trigger failed'; end if; end $$;
 set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 do $$ declare g uuid; msg uuid; begin
  select id into g from public.football_groups limit 1;
  begin insert into public.football_group_messages(group_id,sender_id,client_id,body) values(g,auth.uid(),gen_random_uuid(),'illegal'); raise exception 'direct insert unexpectedly allowed'; exception when insufficient_privilege then null; end;
  perform public.football_membership(g,true);
  select (public.football_send(g,'33333333-3333-4333-8333-333333333333','hello')).id into msg;
  if (select count(*) from public.football_group_messages)<>1 then raise exception 'member cannot see own message'; end if;
  perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
  if (select count(*) from public.football_group_messages)<>0 then raise exception 'nonmember can read messages'; end if;
  begin perform public.football_report(msg,'spam'); raise exception 'nonmember reported'; exception when raise_exception then if sqlerrm='nonmember reported' then raise; end if; end;
  perform public.football_membership(g,true); perform public.football_report(msg,'spam');
 end $$;
 reset role;
 do $$ begin if (select count(*) from public.football_group_reports)<>1 then raise exception 'report missing'; end if; end $$;`);
 sql(db,`insert into auth.users values ('44444444-4444-4444-8444-444444444444');
 insert into public.chat_sessions values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','active',now()+interval '1 hour');
 set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 do $$ begin if not exists(select 1 from public.fanger_lookup_active_chat(null) where result='unavailable') then raise exception 'missing grace helper did not fail closed'; end if; end $$;
 reset role; create function public._refresh_fanger_chat(uuid) returns boolean language sql as $$ select coalesce(current_setting('fanger.test_expired',true),'') <> 'true' $$;
 set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 do $$ begin if not exists(select 1 from public.fanger_lookup_active_chat(null) where result='active' and session_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then raise exception 'restore lookup failed'; end if; end $$;
 select set_config('fanger.test_expired','true',false);
 do $$ begin if not exists(select 1 from public.fanger_lookup_active_chat(null) where result='ended') then raise exception 'expired grace restored'; end if; end $$;
 select set_config('fanger.test_expired','false',false);
 select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
 do $$ begin if not exists(select 1 from public.fanger_lookup_active_chat('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') where result='unavailable') then raise exception 'unauthorized chat disclosed'; end if; end $$;
 reset role; insert into public.chat_sessions values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444444','active',now()+interval '1 hour');
 set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 do $$ begin if not exists(select 1 from public.fanger_lookup_active_chat(null) where result='ambiguous') then raise exception 'overlapping sessions not blocked'; end if; end $$;
 reset role; update public.chat_sessions set status='ended' where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
 set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 do $$ begin if not exists(select 1 from public.fanger_lookup_active_chat('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') where result='ended') then raise exception 'ended restored'; end if;
 if not exists(select 1 from public.fanger_lookup_active_chat(null) where result='none') then raise exception 'ended session rediscovered'; end if; end $$;
 select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
 do $$ declare g uuid; begin select id into g from public.football_groups where fixture_id=1; perform public.football_send(g,gen_random_uuid(),'second user message'); end $$;
 select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 do $$ declare g uuid; mid uuid; begin select id into g from public.football_groups where fixture_id=1;
 if not exists(select 1 from public.football_my_group_state() where group_id=g and unread_count=1) then raise exception 'unread count wrong'; end if;
 select id into mid from public.football_group_messages where group_id=g and sender_id='22222222-2222-4222-8222-222222222222' limit 1;
 perform public.football_save_position(g,mid,17,true);
 if not exists(select 1 from public.football_my_group_state() where group_id=g and unread_count=0 and scroll_message_id=mid and scroll_offset=17) then raise exception 'read and position state wrong'; end if;
 end $$;
 select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
 do $$ declare g uuid; mid uuid; begin select id into g from public.football_groups where fixture_id=1; select id into mid from public.football_group_messages limit 1;
 begin perform public.football_save_position(g,coalesce(mid,gen_random_uuid()),0,true); raise exception 'nonmember saved position'; exception when raise_exception then if sqlerrm='nonmember saved position' then raise; end if; end; end $$;
 reset role;`);
 sql(db,`set role service_role; do $$ declare run_id uuid; begin
 run_id:=public.fixture_start_sync('${nextDay}');
 perform public.fixture_finish_sync(run_id,'[{"id":1,"status":"scheduled","kickoff":"${nextKickoff}","home":{"id":2,"name":"A"},"away":{"id":3,"name":"B"},"competition":{"id":4}}]'::jsonb,'v1'); end $$; reset role;
 do $$ begin if (select count(*) from public.football_groups)<>1 or exists(select 1 from public.fixture_cache_coverage where utc_date='${day}') then raise exception 'reschedule behavior failed'; end if; end $$;
 update public.fixture_quota_window set reserved=0,request_limit=5;`);
 sql(db,`do $$ begin
 if public.football_matchday_open('2026-06-10 13:00Z','scheduled','2026-06-09 22:59:59.999Z') then raise exception 'pre-midnight accepted';end if;
 if not public.football_matchday_open('2026-06-10 13:00Z','scheduled','2026-06-09 23:00:00Z') then raise exception 'midnight rejected';end if;
 if not public.football_matchday_open('2026-06-10 13:00Z','full_time','2026-06-10 22:59:59.999Z') then raise exception 'last minute rejected';end if;
 if public.football_matchday_open('2026-06-10 13:00Z','full_time','2026-06-10 23:00:00Z') then raise exception 'next midnight accepted';end if;
 if public.football_matchday_open('2026-06-10 13:00Z','postponed','2026-06-10 12:00Z') or public.football_matchday_open('2026-06-10 13:00Z','cancelled','2026-06-10 12:00Z') then raise exception 'cancelled/postponed open';end if;
 end $$;
 set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 do $$ declare g uuid; begin select id into g from public.football_groups where fixture_id=1;
 begin perform public.football_send(g,gen_random_uuid(),'too early');raise exception 'future send accepted'; exception when raise_exception then if sqlerrm='future send accepted' then raise;end if;end;
 begin perform public.football_membership(g,true);raise exception 'future join accepted'; exception when raise_exception then if sqlerrm='future join accepted' then raise;end if;end;end $$;reset role;
 update public.fixture_cache set kickoff_at=clock_timestamp()-interval '2 days',payload=jsonb_set(payload,'{status}','"full_time"') where provider_fixture_id=1;
 set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 do $$ declare g uuid;begin select id into g from public.football_groups where fixture_id=1;
 if exists(select 1 from public.football_discover() where id=g) then raise exception 'expired visible';end if;
 if not exists(select 1 from public.football_my_archives() where id=g) then raise exception 'archive missing';end if;
 begin perform public.football_send(g,gen_random_uuid(),'too late');raise exception 'past send accepted';exception when raise_exception then if sqlerrm='past send accepted' then raise;end if;end;
 if (select count(*) from public.football_group_messages)<>2 then raise exception 'history lost';end if; end $$;
 reset role; set role service_role;select public.football_archive_due_rooms();reset role;
 do $$ begin if not exists(select 1 from public.football_groups where fixture_id=1 and archived_at is not null) then raise exception 'archive not recorded';end if;end $$;
 update public.fixture_cache set kickoff_at=clock_timestamp()+interval '2 days',payload=jsonb_set(payload,'{status}','"scheduled"') where provider_fixture_id=1;
 do $$ begin if (select count(*) from public.football_groups)<>1 or exists(select 1 from public.football_groups where fixture_id=1 and archived_at is not null) then raise exception 'reschedule did not reuse room';end if; end $$;`);
 // Concurrent reschedule holds the fixture row before its trigger updates the room.
 // Both RPCs must wait for the new schedule and reject, not act on the old one.
 sql(db,`update public.fixture_cache set kickoff_at=clock_timestamp(),payload=jsonb_set(payload,'{status}','"scheduled"') where provider_fixture_id=1;`);
 const updater=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-h',socket,'-d',db],{stdio:['pipe','pipe','pipe']});
 let updateError='';updater.stderr.on('data',chunk=>updateError+=chunk.toString());
 const finished=new Promise((resolve,reject)=>{updater.on('error',reject);updater.on('exit',code=>code===0?resolve():reject(Error('reschedule process failed: '+updateError)))});
 const ready=new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error('reschedule synchronization timed out')),10000);updater.stdout.on('data',chunk=>{output+=chunk.toString();if(output.includes('LOCKED')){clearTimeout(timer);resolve()}});updater.on('error',reject);updater.on('exit',code=>{if(code!==0){clearTimeout(timer);reject(Error(updateError))}})});
 updater.stdin.end(`begin; update public.fixture_cache set kickoff_at=clock_timestamp()+interval '2 days' where provider_fixture_id=1;\n\\echo LOCKED\nselect pg_sleep(2); commit;\n`);
 await ready;
 const actor=`set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);`;
 const denied=async(action)=>execFileAsync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-h',socket,'-d',db,'-c',actor+`do $$ declare g uuid; begin select id into g from public.football_groups where fixture_id=1; begin ${action}; raise exception 'unexpected_accept'; exception when raise_exception then if sqlerrm='unexpected_accept' then raise; end if; end; end $$;`]);
 const started=Date.now();await Promise.all([denied("perform public.football_send(g,gen_random_uuid(),'race')"),denied('perform public.football_membership(g,true)')]);
 await finished;if(Date.now()-started<500)throw Error('Race test did not observe the held fixture lock');
 sql(db,`do $$ begin if exists(select 1 from public.football_group_messages where body='race') then raise exception 'concurrent stale-schedule send accepted';end if;end $$;`);
 const attempts=await Promise.all(Array.from({length:12},()=>execFileAsync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-h',socket,'-d',db,'-c','set role service_role; select public.fixture_reserve_request();'])));
 if(attempts.filter(x=>x.stdout.trim()==='t').length!==5)throw Error('Concurrent reservations exceeded or underused limit');
 console.log('PASS: isolated PostgreSQL 17: active/ended/ambiguous/unauthorized lookup, fail-closed missing grace helper (grace helper stubbed), unread/scroll state and membership authorization; quota concurrency, fixture room lifecycle and retained history; reschedule/write concurrency NOT tested.');
}catch(e){console.error('FAIL:',e.stderr?.toString()||e.message);process.exitCode=1}finally{try{sql('postgres',`drop database if exists ${db} with (force);`)}catch(e){console.error('Cleanup failed:',e.message);process.exitCode=1}}

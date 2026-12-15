// Disposable socket-only PostgreSQL test with stubbed Vault/pg_net/pg_cron.
import {execFileSync} from 'node:child_process';import {readFileSync} from 'node:fs';import {randomBytes} from 'node:crypto';
const socket=process.env.FANGER_LOCAL_PG_SOCKET;if(socket!=='/home/user/.cache/fanger-pg')throw Error('unsafe socket');
const db='fanger_sched_'+randomBytes(6).toString('hex');
const sql=(database,input)=>execFileSync('psql',['-X','-q','-v','ON_ERROR_STOP=1','-h',socket,'-d',database],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
try{
 sql('postgres',`create database ${db}`);
 sql(db,`do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if; if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role; end if; end $$;
 create schema vault;create schema net;create schema cron;
 create table vault.decrypted_secrets(name text,decrypted_secret text);
 create table net.requests(url text,headers jsonb,body jsonb,timeout integer);
 create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language plpgsql as $$ begin insert into net.requests values(url,headers,body,timeout_milliseconds);return 99; end $$;
 create table cron.jobs(name text,schedule text,command text);
 create function cron.schedule(text,text,text) returns bigint language sql as $$ insert into cron.jobs values($1,$2,$3) returning 1::bigint $$;`);
 const raw=readFileSync(new URL('../../supabase/drafts/20261217100000_fixture_schedule.DRAFT.sql',import.meta.url),'utf8');const guard="do $$ begin raise exception 'UNVERIFIED fixture scheduling migration'; end $$;";
 if(!raw.includes(guard))throw Error('missing draft guard');
 let blocked=false;try{sql(db,raw)}catch{blocked=true}if(!blocked)throw Error('draft guard failed');
 sql(db,raw.replace(guard,''));
 sql(db,`do $$ begin
 if (select count(*) from cron.jobs where name='fanger-fixture-sync' and command='select fanger_private.enqueue_fixture_sync();')<>1 then raise exception 'job mismatch'; end if;
 if has_schema_privilege('anon','fanger_private','usage') or has_schema_privilege('authenticated','fanger_private','usage') or has_function_privilege('authenticated','fanger_private.enqueue_fixture_sync()','execute') then raise exception 'public access'; end if;
 begin perform fanger_private.enqueue_fixture_sync();raise exception 'missing secret accepted'; exception when raise_exception then if sqlerrm='missing secret accepted' then raise; end if; end;
 end $$;
 insert into vault.decrypted_secrets values('fanger_fixture_sync_secret',repeat('a',40));
 do $$ begin if fanger_private.enqueue_fixture_sync()<>99 then raise exception 'wrong request id';end if;
 if not exists(select 1 from net.requests where url='https://osbybpdzrvgzxzfvubad.supabase.co/functions/v1/fixture-sync' and headers->>'Authorization'='Bearer '||repeat('a',40) and body='{}'::jsonb) then raise exception 'wrong request';end if; end $$;
 insert into vault.decrypted_secrets values('fanger_fixture_sync_secret',repeat('b',40));
 do $$ begin begin perform fanger_private.enqueue_fixture_sync();raise exception 'duplicate secret accepted'; exception when raise_exception then if sqlerrm='duplicate secret accepted' then raise; end if; end; end $$;`);
 console.log('PASS: guarded scheduler SQL; stubbed cron/net/Vault; missing/duplicate secret fail closed, grants and fixed target.');
}finally{try{sql('postgres',`drop database if exists ${db} with (force)`)}catch{}}

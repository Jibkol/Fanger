-- DRAFT ONLY. UNVERIFIED. Replaces 20261214120000_football_groups.DRAFT.sql.
-- Depends on 20261215100000_fixture_runtime.DRAFT.sql. Never apply without independent review and recovery gates.
do $$ begin raise exception 'UNVERIFIED football community migration'; end $$;
create table public.football_groups (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('general','fixture')),
 name text not null check(char_length(btrim(name)) between 1 and 100), fixture_id bigint references public.fixture_cache(provider_fixture_id),
 disabled_at timestamptz, fixture_status text, matchday date, archived_at timestamptz, created_at timestamptz not null default now(),
 check((kind='general' and fixture_id is null) or (kind='fixture' and fixture_id is not null)), unique(fixture_id)
);
-- Stable fixture identity means updates/reschedules reuse the existing room.
create function public.football_upsert_fixture_room() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare room_name text; begin
 room_name:=case when coalesce(new.payload->'home'->>'name','')<>'' and coalesce(new.payload->'away'->>'name','')<>'' then left((new.payload->'home'->>'name')||' vs '||(new.payload->'away'->>'name'),100) else 'Match conversation' end;
 insert into public.football_groups(kind,name,fixture_id,fixture_status,matchday) values('fixture',room_name,new.provider_fixture_id,new.payload->>'status',(new.kickoff_at at time zone 'Africa/Lagos')::date)
 on conflict(fixture_id) do update set name=excluded.name,fixture_status=excluded.fixture_status,
 archived_at=case when football_groups.matchday is distinct from excluded.matchday then null else football_groups.archived_at end, matchday=excluded.matchday;
 return new;
end $$;
revoke all on function public.football_upsert_fixture_room() from public,anon,authenticated;
create trigger football_fixture_room_upsert after insert or update of payload,kickoff_at on public.fixture_cache for each row execute function public.football_upsert_fixture_room();
create table public.football_group_members (
 group_id uuid not null references public.football_groups(id), user_id uuid not null references auth.users(id),
 joined_at timestamptz not null default now(), primary key(group_id,user_id)
);
create index football_group_members_user_idx on public.football_group_members(user_id,group_id);
create table public.football_group_messages (
 id uuid primary key default gen_random_uuid(), group_id uuid not null references public.football_groups(id),
 sender_id uuid not null references auth.users(id), client_id uuid not null, body text not null check(char_length(btrim(body)) between 1 and 1000),
 created_at timestamptz not null default now(), hidden_at timestamptz, unique(sender_id,client_id)
);
create index football_group_messages_history_idx on public.football_group_messages(group_id,created_at,id);
create table public.football_group_reports (
 id uuid primary key default gen_random_uuid(), group_id uuid not null references public.football_groups(id),
 message_id uuid not null references public.football_group_messages(id), reporter_id uuid not null references auth.users(id),
 reason text not null check(char_length(btrim(reason)) between 1 and 500), created_at timestamptz not null default now(),
 resolved_at timestamptz, unique(message_id,reporter_id)
);
create table public.football_group_moderation_audit (
 id bigint generated always as identity primary key, actor_id uuid not null references auth.users(id),
 action text not null, target_id uuid not null, created_at timestamptz not null default now()
);
alter table public.football_groups enable row level security;
alter table public.football_group_members enable row level security;
alter table public.football_group_messages enable row level security;
alter table public.football_group_reports enable row level security;
alter table public.football_group_moderation_audit enable row level security;
revoke all on public.football_groups,public.football_group_members,public.football_group_messages,public.football_group_reports,public.football_group_moderation_audit from public,anon,authenticated;
grant select on public.football_groups,public.football_group_members,public.football_group_messages to authenticated;
create policy football_group_discover on public.football_groups for select to authenticated using(disabled_at is null);
create policy football_member_self on public.football_group_members for select to authenticated using(user_id=(select auth.uid()));
create policy football_message_read on public.football_group_messages for select to authenticated using(hidden_at is null and exists(select 1 from public.football_group_members m where m.group_id=football_group_messages.group_id and m.user_id=(select auth.uid())) and exists(select 1 from public.football_groups g where g.id=football_group_messages.group_id and g.disabled_at is null));
-- Access is based on the scheduled matchday in Lagos, not the visitor's clock
-- or a final-whistle estimate. [midnight, next midnight) includes 23:59:59.
-- Postponed/cancelled/abandoned matches are fail-closed until rescheduled.
create function public.football_matchday_open(p_kickoff timestamptz,p_status text,p_at timestamptz) returns boolean
language sql stable set search_path=pg_catalog as $$
 select coalesce(p_status in ('scheduled','live','half_time','extra_time','penalties','full_time','suspended','awarded')
  and (p_at at time zone 'Africa/Lagos')::date=(p_kickoff at time zone 'Africa/Lagos')::date,false)
$$;
revoke all on function public.football_matchday_open(timestamptz,text,timestamptz) from public,anon,authenticated;
create function public.football_room_open(g public.football_groups) returns boolean language sql volatile set search_path=pg_catalog,public as $$
 select coalesce(g.disabled_at is null and g.archived_at is null and (g.kind='general' or (g.kind='fixture' and exists
 (select 1 from public.fixture_cache f where f.provider_fixture_id=g.fixture_id and public.football_matchday_open(f.kickoff_at,g.fixture_status,clock_timestamp())))),false)
$$;
revoke all on function public.football_room_open(public.football_groups) from public,anon,authenticated;

-- Fixture sync updates fixture_cache first and the room trigger second. Follow
-- that lock order and check the window AFTER both locks to avoid a stale
-- schedule admitting a join/send during a concurrent reschedule.
-- Local draft only: still requires independent review and concurrency tests.
create function public.football_lock_open_room(p_group uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,public as $$
declare fid bigint; room public.football_groups%rowtype; begin
 select fixture_id into fid from public.football_groups where id=p_group;
 if not found then return false; end if;
 if fid is not null then
  perform 1 from public.fixture_cache where provider_fixture_id=fid for share;
  if not found then return false; end if;
 end if;
 select * into room from public.football_groups where id=p_group for share;
 if not found or room.fixture_id is distinct from fid then return false; end if;
 return public.football_room_open(room);
end $$;
revoke all on function public.football_lock_open_room(uuid) from public,anon,authenticated;

create function public.football_archive_due_rooms() returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare n integer; begin
 update public.football_groups g set archived_at=clock_timestamp() from public.fixture_cache f
 where g.fixture_id=f.provider_fixture_id and g.kind='fixture' and g.archived_at is null
 and (clock_timestamp() at time zone 'Africa/Lagos')::date > (f.kickoff_at at time zone 'Africa/Lagos')::date;
 get diagnostics n=row_count; return n;
end $$;
revoke all on function public.football_archive_due_rooms() from public,anon,authenticated;
grant execute on function public.football_archive_due_rooms() to service_role;
-- Counts are aggregated in a security-definer RPC; individual membership lists are not disclosed.
create function public.football_discover() returns table(id uuid,kind text,name text,fixture_id bigint,member_count bigint,joined boolean)
language sql stable security definer set search_path=pg_catalog,public as $$
 select g.id,g.kind,g.name,g.fixture_id,(select count(*) from public.football_group_members m where m.group_id=g.id),
 exists(select 1 from public.football_group_members m where m.group_id=g.id and m.user_id=auth.uid())
 from public.football_groups g where auth.uid() is not null and public.football_room_open(g) order by g.name,g.id limit 500
$$;
-- Archived rooms are discoverable only by existing members, for read-only history.
create function public.football_my_archives() returns table(id uuid,kind text,name text,fixture_id bigint,member_count bigint,joined boolean,archived boolean)
language sql stable security definer set search_path=pg_catalog,public as $$
 select g.id,g.kind,g.name,g.fixture_id,(select count(*) from public.football_group_members m where m.group_id=g.id),true,true
 from public.football_groups g join public.football_group_members mine on mine.group_id=g.id and mine.user_id=auth.uid()
 where auth.uid() is not null and g.kind='fixture' and g.disabled_at is null and
 (g.archived_at is not null or (not public.football_room_open(g) and exists (select 1 from public.football_group_messages msg where msg.group_id=g.id and msg.hidden_at is null)))
 order by g.name,g.id limit 500
$$;
revoke all on function public.football_my_archives() from public,anon,authenticated;
grant execute on function public.football_my_archives() to authenticated;
create function public.football_membership(p_group uuid,p_join boolean) returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); begin
 if u is null or p_join is null then raise exception 'unauthorized'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_group::text,31));
 if p_join then
  if not public.football_lock_open_room(p_group) then raise exception 'unavailable'; end if;
  insert into public.football_group_members(group_id,user_id) values(p_group,u) on conflict do nothing;
 else delete from public.football_group_members where group_id=p_group and user_id=u; end if;
end $$;
create function public.football_send(p_group uuid,p_client_id uuid,p_body text) returns public.football_group_messages language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); result public.football_group_messages; begin
 if u is null or p_client_id is null or p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then raise exception 'invalid_request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,32));
 if not public.football_lock_open_room(p_group) then raise exception 'not_member'; end if;
 perform 1 from public.football_group_members m where m.group_id=p_group and m.user_id=u for share;
 if not found then raise exception 'not_member'; end if;
 select * into result from public.football_group_messages where sender_id=u and client_id=p_client_id;
 if found then if result.group_id<>p_group or result.body<>btrim(p_body) then raise exception 'idempotency_conflict'; end if; return result; end if;
 if (select count(*) from public.football_group_messages where sender_id=u and created_at>now()-interval '1 minute')>=15 then raise exception 'rate_limited'; end if;
 insert into public.football_group_messages(group_id,sender_id,client_id,body) values(p_group,u,p_client_id,btrim(p_body)) returning * into result; return result;
end $$;
create function public.football_report(p_message uuid,p_reason text) returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); g uuid; begin
 if u is null or p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then raise exception 'invalid_request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,33));
 select msg.group_id into g from public.football_group_messages msg join public.football_group_members m on m.group_id=msg.group_id and m.user_id=u join public.football_groups grp on grp.id=msg.group_id and grp.disabled_at is null where msg.id=p_message and msg.hidden_at is null;
 if g is null then raise exception 'unavailable'; end if;
 if (select count(*) from public.football_group_reports where reporter_id=u and created_at>now()-interval '1 hour')>=10 then raise exception 'rate_limited'; end if;
 insert into public.football_group_reports(group_id,message_id,reporter_id,reason) values(g,p_message,u,btrim(p_reason)) on conflict(message_id,reporter_id) do nothing;
end $$;
revoke all on function public.football_discover(),public.football_membership(uuid,boolean),public.football_send(uuid,uuid,text),public.football_report(uuid,text) from public,anon,authenticated;
grant execute on function public.football_discover(),public.football_membership(uuid,boolean),public.football_send(uuid,uuid,text),public.football_report(uuid,text) to authenticated;
-- Realtime publication intentionally not modified: review publication access and RLS behavior in isolated staging first.
-- No moderation or group-creation RPC is granted: owner authorization and audited service control remain to be implemented.

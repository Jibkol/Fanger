-- DRAFT ONLY: DO NOT APPLY. Not validated against PostgreSQL, Supabase, or concurrent clients.
-- FANGER chat continuity and delivery safeguards.
-- Source-only until explicitly reviewed and applied to an approved staging project.
-- Requires pg_cron for scheduled presence expiry and retention deletion; this migration fails closed if unavailable.
-- Immediate safety guard: intentionally abort the transaction before any schema/data change.
begin;
do $$ begin raise exception 'UNREVIEWED DRAFT: do not execute'; end $$;

alter table public.chat_sessions
  add column if not exists participant_a_last_seen_at timestamptz,
  add column if not exists participant_b_last_seen_at timestamptz,
  add column if not exists participant_a_interrupted_at timestamptz,
  add column if not exists participant_b_interrupted_at timestamptz,
  add column if not exists participant_a_reconnect_until timestamptz,
  add column if not exists participant_b_reconnect_until timestamptz,
  add column if not exists ended_by uuid references auth.users(id) on delete set null,
  add column if not exists end_reason text;

update public.chat_sessions
set participant_a_last_seen_at = coalesce(participant_a_last_seen_at, created_at),
    participant_b_last_seen_at = coalesce(participant_b_last_seen_at, created_at)
where status = 'active';

alter table public.chat_sessions drop constraint if exists chat_sessions_end_reason_check;
alter table public.chat_sessions add constraint chat_sessions_end_reason_check
  check (end_reason is null or end_reason in ('skip','leave','report','blocked','reconnect_expired','session_ttl','moderation'));

-- A reservation row gives a single-column unique invariant across both participant positions.
create table if not exists public.active_fanger_participants (
  user_id uuid primary key references auth.users(id) on delete cascade,
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  reserved_at timestamptz not null default now()
);
alter table public.active_fanger_participants enable row level security;
revoke all on public.active_fanger_participants from public, anon, authenticated;

do $$
begin
  if exists (
    select u.user_id from (
      select s.participant_a as user_id from public.chat_sessions s where s.status='active' and s.expires_at>now()
      union all
      select s.participant_b as user_id from public.chat_sessions s where s.status='active' and s.expires_at>now()
    ) u group by u.user_id having count(*) > 1
  ) then
    raise exception 'Active FANGER sessions already overlap; resolve those rows before applying continuity safeguards';
  end if;
end $$;

insert into public.active_fanger_participants(user_id,session_id)
select s.participant_a,s.id from public.chat_sessions s where s.status='active' and s.expires_at>now()
union all
select s.participant_b,s.id from public.chat_sessions s where s.status='active' and s.expires_at>now()
on conflict (user_id) do nothing;

create index if not exists active_fanger_participants_session_idx on public.active_fanger_participants(session_id);

-- Client UUID is the retry/idempotency key. Existing messages are assigned unique keys before NOT NULL.
alter table public.chat_messages add column if not exists client_message_id uuid;
update public.chat_messages set client_message_id=gen_random_uuid() where client_message_id is null;
alter table public.chat_messages alter column client_message_id set default gen_random_uuid();
alter table public.chat_messages alter column client_message_id set not null;
create unique index if not exists chat_messages_idempotency_idx
  on public.chat_messages(session_id,sender_id,client_message_id);
create index if not exists chat_messages_session_order_idx
  on public.chat_messages(session_id,created_at,id);

create table if not exists public.fanger_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id,blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.fanger_blocks enable row level security;
revoke all on public.fanger_blocks from public, anon, authenticated;

create table if not exists public.chat_recovery_requests (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  responded_at timestamptz,
  check (requester_id <> recipient_id),
  check (expires_at > created_at)
);
alter table public.chat_recovery_requests enable row level security;
revoke all on public.chat_recovery_requests from public, anon, authenticated;
create unique index if not exists chat_recovery_one_pending_session_idx
  on public.chat_recovery_requests(session_id) where status='pending';
create index if not exists chat_recovery_inbox_idx
  on public.chat_recovery_requests(recipient_id,status,expires_at);

create table if not exists public.fanger_chat_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event text not null check (event in ('interrupted','returned','skip','leave','report','blocked','reconnect_expired','session_ttl','recovery_requested','recovery_declined','recovery_accepted')),
  created_at timestamptz not null default now()
);
alter table public.fanger_chat_events enable row level security;
revoke all on public.fanger_chat_events from public, anon, authenticated;
create index if not exists fanger_chat_events_session_time_idx on public.fanger_chat_events(session_id,created_at);

-- Remove direct client inserts: all sends pass through the atomic, idempotent RPC below.
drop policy if exists messages_send_as_participant on public.chat_messages;
drop policy if exists reports_create_self on public.safety_reports;

create or replace function public._refresh_fanger_chat(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s public.chat_sessions%rowtype;
  v_now timestamptz := clock_timestamp();
  v_a_deadline timestamptz;
  v_b_deadline timestamptz;
begin
  select * into v_s from public.chat_sessions s where s.id=p_session_id for update;
  if not found or v_s.status <> 'active' then return false; end if;

  if v_s.expires_at <= v_now then
    update public.chat_sessions set status='expired',ended_at=v_now,end_reason='session_ttl'
    where id=p_session_id and status='active';
    delete from public.active_fanger_participants where session_id=p_session_id;
    delete from public.match_queue where user_id in (v_s.participant_a,v_s.participant_b);
    insert into public.fanger_chat_events(session_id,event) values (p_session_id,'session_ttl');
    return false;
  end if;

  v_a_deadline := coalesce(v_s.participant_a_reconnect_until,
    case when v_s.participant_a_last_seen_at <= v_now - interval '30 seconds'
      then v_s.participant_a_last_seen_at + interval '150 seconds' end);
  v_b_deadline := coalesce(v_s.participant_b_reconnect_until,
    case when v_s.participant_b_last_seen_at <= v_now - interval '30 seconds'
      then v_s.participant_b_last_seen_at + interval '150 seconds' end);

  if v_a_deadline is not null and v_s.participant_a_interrupted_at is null then
    update public.chat_sessions set participant_a_interrupted_at=participant_a_last_seen_at + interval '30 seconds',
      participant_a_reconnect_until=v_a_deadline where id=p_session_id;
    insert into public.fanger_chat_events(session_id,actor_id,event)
      values (p_session_id,v_s.participant_a,'interrupted');
  end if;
  if v_b_deadline is not null and v_s.participant_b_interrupted_at is null then
    update public.chat_sessions set participant_b_interrupted_at=participant_b_last_seen_at + interval '30 seconds',
      participant_b_reconnect_until=v_b_deadline where id=p_session_id;
    insert into public.fanger_chat_events(session_id,actor_id,event)
      values (p_session_id,v_s.participant_b,'interrupted');
  end if;

  if (v_a_deadline is not null and v_a_deadline <= v_now)
     or (v_b_deadline is not null and v_b_deadline <= v_now) then
    update public.chat_sessions set status='ended',ended_at=v_now,end_reason='reconnect_expired'
    where id=p_session_id and status='active';
    update public.chat_messages set expires_at=greatest(expires_at,v_now + interval '30 minutes')
      where session_id=p_session_id;
    delete from public.active_fanger_participants where session_id=p_session_id;
    delete from public.match_queue where user_id in (v_s.participant_a,v_s.participant_b);
    insert into public.fanger_chat_events(session_id,event) values (p_session_id,'reconnect_expired');
    return false;
  end if;
  return true;
end;
$$;
revoke all on function public._refresh_fanger_chat(uuid) from public,anon,authenticated;

create or replace function public.start_fanger_match()
returns table(result text, session_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_other uuid;
  v_session uuid;
  v_last_attempt timestamptz;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not exists(select 1 from public.profiles p where p.user_id=v_user) then
    raise exception 'Complete a fan profile before matching' using errcode='42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
  select ap.session_id into v_session from public.active_fanger_participants ap
    join public.chat_sessions s on s.id=ap.session_id
    where ap.user_id=v_user and s.status='active' and s.expires_at>clock_timestamp();
  if v_session is not null then
    if public._refresh_fanger_chat(v_session) then
      return query select 'matched'::text,v_session; return;
    end if;
  end if;

  delete from public.match_queue q where q.expires_at<=clock_timestamp();
  insert into public.match_queue(user_id) values(v_user) on conflict(user_id) do nothing;
  select q.last_attempt_at into v_last_attempt from public.match_queue q where q.user_id=v_user for update;
  if v_last_attempt > clock_timestamp()-interval '2 seconds' then
    return query select 'queued'::text,null::uuid; return;
  end if;
  update public.match_queue q set last_attempt_at=clock_timestamp(),expires_at=clock_timestamp()+interval '3 minutes'
    where q.user_id=v_user;

  select q.user_id into v_other
  from public.match_queue q
  join public.profiles p on p.user_id=q.user_id
  where q.user_id<>v_user and q.expires_at>clock_timestamp()
    and not exists(select 1 from public.active_fanger_participants ap where ap.user_id=q.user_id)
    and not exists(select 1 from public.fanger_blocks b where (b.blocker_id=v_user and b.blocked_id=q.user_id)
      or (b.blocker_id=q.user_id and b.blocked_id=v_user))
    and not exists(select 1 from public.chat_sessions s where s.status='active' and s.expires_at>clock_timestamp()
      and q.user_id in(s.participant_a,s.participant_b))
  order by q.enqueued_at,q.user_id
  for update of q skip locked limit 1;

  if v_other is null then return query select 'queued'::text,null::uuid; return; end if;
  if not exists(select 1 from public.profiles p where p.user_id=v_other)
    or exists(select 1 from public.fanger_blocks b where (b.blocker_id=v_user and b.blocked_id=v_other)
      or (b.blocker_id=v_other and b.blocked_id=v_user)) then
    return query select 'queued'::text,null::uuid; return;
  end if;

  insert into public.chat_sessions(participant_a,participant_b,status,expires_at,participant_a_last_seen_at,participant_b_last_seen_at)
    values(v_user,v_other,'active',clock_timestamp()+interval '24 hours',clock_timestamp(),clock_timestamp())
    returning id into v_session;
  insert into public.active_fanger_participants(user_id,session_id)
    values(v_user,v_session),(v_other,v_session);
  delete from public.match_queue q where q.user_id in(v_user,v_other);
  return query select 'matched'::text,v_session;
exception when unique_violation then
  return query select 'queued'::text,null::uuid;
end;
$$;
revoke all on function public.start_fanger_match() from public,anon;
grant execute on function public.start_fanger_match() to authenticated;

create or replace function public.recover_fanger_chat()
returns table(result text,session_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_session uuid;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
  select ap.session_id into v_session from public.active_fanger_participants ap
  join public.chat_sessions s on s.id=ap.session_id
  where ap.user_id=v_user and s.status='active' order by s.created_at desc limit 1;
  if v_session is null then return query select 'none'::text,null::uuid; return; end if;
  if not public._refresh_fanger_chat(v_session) then return query select 'expired'::text,null::uuid; return; end if;
  update public.chat_sessions s set
    participant_a_last_seen_at=case when s.participant_a=v_user then clock_timestamp() else s.participant_a_last_seen_at end,
    participant_a_interrupted_at=case when s.participant_a=v_user then null else s.participant_a_interrupted_at end,
    participant_a_reconnect_until=case when s.participant_a=v_user then null else s.participant_a_reconnect_until end,
    participant_b_last_seen_at=case when s.participant_b=v_user then clock_timestamp() else s.participant_b_last_seen_at end,
    participant_b_interrupted_at=case when s.participant_b=v_user then null else s.participant_b_interrupted_at end,
    participant_b_reconnect_until=case when s.participant_b=v_user then null else s.participant_b_reconnect_until end
  where s.id=v_session;
  insert into public.fanger_chat_events(session_id,actor_id,event) values(v_session,v_user,'returned');
  return query select 'matched'::text,v_session;
end;
$$;
revoke all on function public.recover_fanger_chat() from public,anon;
grant execute on function public.recover_fanger_chat() to authenticated;

create or replace function public.heartbeat_fanger_chat(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not exists(select 1 from public.chat_sessions s where s.id=p_session_id and s.status='active'
    and v_user in(s.participant_a,s.participant_b)) then return false; end if;
  if not public._refresh_fanger_chat(p_session_id) then return false; end if;
  update public.chat_sessions s set
    participant_a_last_seen_at=case when s.participant_a=v_user then clock_timestamp() else s.participant_a_last_seen_at end,
    participant_a_interrupted_at=case when s.participant_a=v_user then null else s.participant_a_interrupted_at end,
    participant_a_reconnect_until=case when s.participant_a=v_user then null else s.participant_a_reconnect_until end,
    participant_b_last_seen_at=case when s.participant_b=v_user then clock_timestamp() else s.participant_b_last_seen_at end,
    participant_b_interrupted_at=case when s.participant_b=v_user then null else s.participant_b_interrupted_at end,
    participant_b_reconnect_until=case when s.participant_b=v_user then null else s.participant_b_reconnect_until end
  where s.id=p_session_id;
  return true;
end;
$$;
revoke all on function public.heartbeat_fanger_chat(uuid) from public,anon;
grant execute on function public.heartbeat_fanger_chat(uuid) to authenticated;

create or replace function public.send_fanger_message(p_session_id uuid,p_client_message_id uuid,p_body text)
returns table(id uuid,sender_id uuid,body text,created_at timestamptz,client_message_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_msg public.chat_messages%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_client_message_id is null then raise exception 'Message id required' using errcode='22023'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 2000 then
    raise exception 'Message must contain 1 to 2000 characters' using errcode='22023';
  end if;
  if not exists(select 1 from public.chat_sessions s where s.id=p_session_id and v_user in(s.participant_a,s.participant_b)) then
    raise exception 'Not a participant' using errcode='42501';
  end if;
  if not public._refresh_fanger_chat(p_session_id) then raise exception 'Conversation is not active' using errcode='P0001'; end if;
  if not exists(select 1 from public.chat_sessions s where s.id=p_session_id and s.status='active'
    and s.expires_at>clock_timestamp() and v_user in(s.participant_a,s.participant_b)) then
    raise exception 'Conversation is not active for this participant' using errcode='42501';
  end if;
  select * into v_msg from public.chat_messages m where m.session_id=p_session_id and m.sender_id=v_user
    and m.client_message_id=p_client_message_id;
  if not found then
    begin
      insert into public.chat_messages(session_id,sender_id,body,client_message_id)
        values(p_session_id,v_user,btrim(p_body),p_client_message_id)
        returning * into v_msg;
    exception when unique_violation then
      select * into v_msg from public.chat_messages m where m.session_id=p_session_id and m.sender_id=v_user
        and m.client_message_id=p_client_message_id;
    end;
  end if;
  return query select v_msg.id,v_msg.sender_id,v_msg.body,v_msg.created_at,v_msg.client_message_id;
end;
$$;
revoke all on function public.send_fanger_message(uuid,uuid,text) from public,anon;
grant execute on function public.send_fanger_message(uuid,uuid,text) to authenticated;

create or replace function public.end_fanger_match(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_changed boolean;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  update public.chat_sessions s set status='ended',ended_at=clock_timestamp(),ended_by=v_user,end_reason='skip'
  where s.id=p_session_id and s.status='active' and v_user in(s.participant_a,s.participant_b);
  v_changed:=found;
  if v_changed then
    update public.chat_messages set expires_at=greatest(expires_at,clock_timestamp()+interval '30 minutes') where session_id=p_session_id;
    delete from public.active_fanger_participants where session_id=p_session_id;
    delete from public.match_queue where user_id in(select s.participant_a from public.chat_sessions s where s.id=p_session_id
      union select s.participant_b from public.chat_sessions s where s.id=p_session_id);
    insert into public.fanger_chat_events(session_id,actor_id,event) values(p_session_id,v_user,'skip');
  end if;
  return coalesce(v_changed,false);
end;
$$;
revoke all on function public.end_fanger_match(uuid) from public,anon;
grant execute on function public.end_fanger_match(uuid) to authenticated;

create or replace function public.leave_fanger_match(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_s public.chat_sessions%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  update public.chat_sessions s set status='ended',ended_at=clock_timestamp(),ended_by=v_user,end_reason='leave'
    where s.id=p_session_id and s.status='active' and v_user in(s.participant_a,s.participant_b) returning * into v_s;
  if not found then return false; end if;
  update public.chat_messages set expires_at=greatest(expires_at,clock_timestamp()+interval '30 minutes') where session_id=p_session_id;
  delete from public.active_fanger_participants where session_id=p_session_id;
  delete from public.match_queue where user_id in(v_s.participant_a,v_s.participant_b);
  insert into public.fanger_chat_events(session_id,actor_id,event) values(p_session_id,v_user,'leave');
  return true;
end;
$$;
revoke all on function public.leave_fanger_match(uuid) from public,anon;
grant execute on function public.leave_fanger_match(uuid) to authenticated;

create or replace function public.block_fanger_participant(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_other uuid; v_s public.chat_sessions%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select * into v_s from public.chat_sessions s where s.id=p_session_id and v_user in(s.participant_a,s.participant_b) for update;
  if not found then return false; end if;
  v_other:=case when v_s.participant_a=v_user then v_s.participant_b else v_s.participant_a end;
  insert into public.fanger_blocks(blocker_id,blocked_id) values(v_user,v_other) on conflict do nothing;
  if v_s.status='active' then
    update public.chat_sessions set status='ended',ended_at=clock_timestamp(),ended_by=v_user,end_reason='blocked' where id=p_session_id;
    update public.chat_messages set expires_at=greatest(expires_at,clock_timestamp()+interval '30 minutes') where session_id=p_session_id;
    delete from public.active_fanger_participants where session_id=p_session_id;
    delete from public.match_queue where user_id in(v_s.participant_a,v_s.participant_b);
    insert into public.fanger_chat_events(session_id,actor_id,event) values(p_session_id,v_user,'blocked');
  end if;
  return true;
end;
$$;
revoke all on function public.block_fanger_participant(uuid) from public,anon;
grant execute on function public.block_fanger_participant(uuid) to authenticated;

create or replace function public.report_fanger_participant(p_session_id uuid,p_category text,p_details text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_s public.chat_sessions%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_category not in('harassment','spam','threat','sexual_content','other') then
    raise exception 'Invalid report category' using errcode='22023';
  end if;
  select * into v_s from public.chat_sessions s where s.id=p_session_id and v_user in(s.participant_a,s.participant_b) for update;
  if not found or v_s.status not in('active','ended') then return false; end if;
  insert into public.safety_reports(session_id,reporter_id,category,details)
    values(p_session_id,v_user,p_category,left(nullif(btrim(p_details),''),1000));
  update public.chat_sessions set status='reported',ended_at=clock_timestamp(),ended_by=v_user,end_reason='report'
    where id=p_session_id and status in('active','ended');
  update public.chat_messages set expires_at=greatest(expires_at,clock_timestamp()+interval '30 minutes') where session_id=p_session_id;
  delete from public.active_fanger_participants where session_id=p_session_id;
  delete from public.match_queue where user_id in(v_s.participant_a,v_s.participant_b);
  insert into public.fanger_chat_events(session_id,actor_id,event) values(p_session_id,v_user,'report');
  return true;
end;
$$;
revoke all on function public.report_fanger_participant(uuid,text,text) from public,anon;
grant execute on function public.report_fanger_participant(uuid,text,text) to authenticated;

create or replace function public.request_fanger_chat_recovery(p_session_id uuid)
returns table(request_id uuid,recipient_id uuid,expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_s public.chat_sessions%rowtype; v_other uuid; v_req public.chat_recovery_requests%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select * into v_s from public.chat_sessions s where s.id=p_session_id and v_user in(s.participant_a,s.participant_b) for update;
  if not found or v_s.status<>'ended' or v_s.end_reason in('report','blocked','moderation')
    or v_s.ended_at is null or v_s.ended_at<clock_timestamp()-interval '30 minutes' then
    raise exception 'Conversation is not eligible for recovery' using errcode='P0001';
  end if;
  if exists(select 1 from public.safety_reports r where r.session_id=p_session_id)
    or exists(select 1 from public.fanger_blocks b where (b.blocker_id=v_s.participant_a and b.blocked_id=v_s.participant_b)
      or (b.blocker_id=v_s.participant_b and b.blocked_id=v_s.participant_a)) then
    raise exception 'Safety restrictions prohibit recovery' using errcode='42501';
  end if;
  v_other:=case when v_s.participant_a=v_user then v_s.participant_b else v_s.participant_a end;
  select * into v_req from public.chat_recovery_requests r where r.session_id=p_session_id and r.status='pending' and r.expires_at>clock_timestamp();
  if found then return query select v_req.id,v_req.recipient_id,v_req.expires_at; return; end if;
  insert into public.chat_recovery_requests(session_id,requester_id,recipient_id,expires_at)
    values(p_session_id,v_user,v_other,least(clock_timestamp()+interval '30 minutes',v_s.ended_at+interval '30 minutes'))
    returning * into v_req;
  insert into public.fanger_chat_events(session_id,actor_id,event) values(p_session_id,v_user,'recovery_requested');
  return query select v_req.id,v_req.recipient_id,v_req.expires_at;
end;
$$;
revoke all on function public.request_fanger_chat_recovery(uuid) from public,anon;
grant execute on function public.request_fanger_chat_recovery(uuid) to authenticated;

create or replace function public.get_fanger_recovery_inbox()
returns table(request_id uuid,session_id uuid,requester_nickname text,requester_club text,expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  update public.chat_recovery_requests set status='expired',responded_at=clock_timestamp()
    where recipient_id=v_user and status='pending' and expires_at<=clock_timestamp();
  return query select r.id,r.session_id,p.nickname,p.primary_club,r.expires_at
    from public.chat_recovery_requests r join public.profiles p on p.user_id=r.requester_id
    join public.chat_sessions s on s.id=r.session_id
    where r.recipient_id=v_user and r.status='pending' and r.expires_at>clock_timestamp()
      and s.status='ended' and not exists(select 1 from public.safety_reports sr where sr.session_id=s.id)
      and not exists(select 1 from public.fanger_blocks b where (b.blocker_id=s.participant_a and b.blocked_id=s.participant_b)
        or (b.blocker_id=s.participant_b and b.blocked_id=s.participant_a));
end;
$$;
revoke all on function public.get_fanger_recovery_inbox() from public,anon;
grant execute on function public.get_fanger_recovery_inbox() to authenticated;

create or replace function public.respond_fanger_chat_recovery(p_request_id uuid,p_accept boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_req public.chat_recovery_requests%rowtype; v_s public.chat_sessions%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select * into v_req from public.chat_recovery_requests r where r.id=p_request_id for update;
  if not found or v_req.recipient_id<>v_user then raise exception 'Recovery request not found' using errcode='42501'; end if;
  if v_req.status<>'pending' or v_req.expires_at<=clock_timestamp() then
    update public.chat_recovery_requests set status='expired',responded_at=clock_timestamp() where id=p_request_id and status='pending';
    return 'expired';
  end if;
  select * into v_s from public.chat_sessions s where s.id=v_req.session_id for update;
  if v_s.status<>'ended' or v_s.ended_at<clock_timestamp()-interval '30 minutes'
    or exists(select 1 from public.safety_reports r where r.session_id=v_s.id)
    or exists(select 1 from public.fanger_blocks b where (b.blocker_id=v_s.participant_a and b.blocked_id=v_s.participant_b)
      or (b.blocker_id=v_s.participant_b and b.blocked_id=v_s.participant_a)) then
    update public.chat_recovery_requests set status='expired',responded_at=clock_timestamp() where id=p_request_id;
    return 'restricted';
  end if;
  if not p_accept then
    update public.chat_recovery_requests set status='declined',responded_at=clock_timestamp() where id=p_request_id;
    insert into public.fanger_chat_events(session_id,actor_id,event) values(v_s.id,v_user,'recovery_declined');
    return 'declined';
  end if;
  if exists(select 1 from public.active_fanger_participants where user_id in(v_s.participant_a,v_s.participant_b)) then
    return 'busy';
  end if;
  update public.chat_sessions set status='active',ended_at=null,ended_by=null,end_reason=null,
    expires_at=clock_timestamp()+interval '24 hours',participant_a_last_seen_at=clock_timestamp(),participant_b_last_seen_at=clock_timestamp(),
    participant_a_interrupted_at=null,participant_b_interrupted_at=null,
    participant_a_reconnect_until=null,participant_b_reconnect_until=null where id=v_s.id;
  insert into public.active_fanger_participants(user_id,session_id) values(v_s.participant_a,v_s.id),(v_s.participant_b,v_s.id);
  update public.chat_recovery_requests set status='accepted',responded_at=clock_timestamp() where id=p_request_id;
  update public.chat_recovery_requests set status='expired',responded_at=clock_timestamp()
    where session_id=v_s.id and id<>p_request_id and status='pending';
  insert into public.fanger_chat_events(session_id,actor_id,event) values(v_s.id,v_user,'recovery_accepted');
  return 'accepted';
exception when unique_violation then
  return 'busy';
end;
$$;
revoke all on function public.respond_fanger_chat_recovery(uuid,boolean) from public,anon;
grant execute on function public.respond_fanger_chat_recovery(uuid,boolean) to authenticated;

create or replace function public.get_fanger_match_partner(p_session_id uuid)
returns table(nickname text,primary_club text)
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not exists(select 1 from public.chat_sessions s where s.id=p_session_id and v_user in(s.participant_a,s.participant_b)) then return; end if;
  if not public._refresh_fanger_chat(p_session_id) then return; end if;
  return query select p.nickname,p.primary_club from public.chat_sessions s
    join public.profiles p on p.user_id=case when s.participant_a=v_user then s.participant_b else s.participant_a end
    where s.id=p_session_id and s.status='active' and s.expires_at>clock_timestamp()
      and v_user in(s.participant_a,s.participant_b);
end;
$$;
revoke all on function public.get_fanger_match_partner(uuid) from public,anon;
grant execute on function public.get_fanger_match_partner(uuid) to authenticated;

create or replace function public.get_fanger_session_status(p_session_id uuid)
returns table(status text,expires_at timestamptz,partner_interrupted boolean,partner_reconnect_until timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not exists(select 1 from public.chat_sessions s where s.id=p_session_id and v_user in(s.participant_a,s.participant_b)) then return; end if;
  perform public._refresh_fanger_chat(p_session_id);
  return query select s.status,s.expires_at,
    case when s.participant_a=v_user then s.participant_b_interrupted_at is not null else s.participant_a_interrupted_at is not null end,
    case when s.participant_a=v_user then s.participant_b_reconnect_until else s.participant_a_reconnect_until end
  from public.chat_sessions s where s.id=p_session_id and v_user in(s.participant_a,s.participant_b);
end;
$$;
revoke all on function public.get_fanger_session_status(uuid) from public,anon;
grant execute on function public.get_fanger_session_status(uuid) to authenticated;

create or replace function public.sweep_fanger_chat_presence()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v record; n integer:=0;
begin
  for v in select s.id from public.chat_sessions s where s.status='active' and s.expires_at>clock_timestamp()
    and (s.participant_a_last_seen_at<=clock_timestamp()-interval '30 seconds'
      or s.participant_b_last_seen_at<=clock_timestamp()-interval '30 seconds')
    order by s.created_at for update skip locked
  loop
    perform public._refresh_fanger_chat(v.id); n:=n+1;
  end loop;
  update public.chat_recovery_requests set status='expired',responded_at=clock_timestamp()
    where status='pending' and expires_at<=clock_timestamp();
  return n;
end;
$$;
revoke all on function public.sweep_fanger_chat_presence() from public,anon,authenticated;

create or replace function public.purge_expired_fanger_data()
returns table(deleted_messages bigint,deleted_sessions bigint,deleted_reports bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare m bigint:=0; s bigint:=0; r bigint:=0;
begin
  delete from public.chat_recovery_requests where expires_at<=clock_timestamp() or status<>'pending' and responded_at<=clock_timestamp()-interval '30 days';
  delete from public.chat_messages where expires_at<=clock_timestamp(); get diagnostics m=row_count;
  delete from public.chat_sessions where expires_at<=clock_timestamp() and status<>'active'; get diagnostics s=row_count;
  delete from public.safety_reports where expires_at<=clock_timestamp(); get diagnostics r=row_count;
  return query select m,s,r;
end;
$$;
revoke all on function public.purge_expired_fanger_data() from public,anon,authenticated;

-- Verify that the publication contains the session state so peers see interruption/end transitions.
do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_sessions') then
    alter publication supabase_realtime add table public.chat_sessions;
  end if;
end $$;

-- Scheduled server-side liveness enforcement and actual TTL deletion; not a browser timer.
do $$
declare v_job bigint;
begin
  if not exists(select 1 from pg_extension where extname='pg_cron') then
    raise exception 'Enable pg_cron in the approved Supabase project before applying FANGER continuity migration';
  end if;
  select jobid into v_job from cron.job where jobname='fanger-chat-presence-sweep' limit 1;
  if v_job is not null then perform cron.unschedule(v_job); end if;
  perform cron.schedule('fanger-chat-presence-sweep','* * * * *','select public.sweep_fanger_chat_presence()');
  select jobid into v_job from cron.job where jobname='fanger-expired-data-purge' limit 1;
  if v_job is not null then perform cron.unschedule(v_job); end if;
  perform cron.schedule('fanger-expired-data-purge','*/15 * * * *','select public.purge_expired_fanger_data()');
end $$;

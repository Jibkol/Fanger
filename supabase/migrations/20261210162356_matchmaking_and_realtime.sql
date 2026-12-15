-- Server-authoritative queue/matching foundation for Fanger.
-- Applied only to dedicated Fanger project ikpgzbvrjgwztzokwzui.
-- Supabase migration version: 20261210162356.

create table if not exists public.match_queue (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enqueued_at timestamptz not null default now(),
  last_attempt_at timestamptz not null default (now() - interval '3 seconds'),
  expires_at timestamptz not null default (now() + interval '3 minutes')
);
create index if not exists match_queue_waiting_idx on public.match_queue(expires_at,enqueued_at);
alter table public.match_queue enable row level security;
-- Intentionally no client policies: queue state is private and written only through the RPC.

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
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles p where p.user_id=v_user) then
    raise exception 'Complete a fan profile before matching' using errcode = '42501';
  end if;

  select s.id into v_session
  from public.chat_sessions s
  where s.status='active' and s.expires_at>now()
    and v_user in (s.participant_a,s.participant_b)
  order by s.created_at desc limit 1;
  if v_session is not null then
    return query select 'matched'::text,v_session;
    return;
  end if;

  delete from public.match_queue q where q.expires_at<=now();
  insert into public.match_queue(user_id) values (v_user) on conflict(user_id) do nothing;
  select q.last_attempt_at into v_last_attempt from public.match_queue q where q.user_id=v_user for update;
  if v_last_attempt > now() - interval '2 seconds' then
    return query select 'queued'::text,null::uuid;
    return;
  end if;
  update public.match_queue q set last_attempt_at=now(),expires_at=now()+interval '3 minutes' where q.user_id=v_user;

  select q.user_id into v_other
  from public.match_queue q
  where q.user_id<>v_user and q.expires_at>now()
    and not exists (
      select 1 from public.chat_sessions s
      where s.status='active' and s.expires_at>now()
        and q.user_id in (s.participant_a,s.participant_b)
    )
  order by q.enqueued_at
  for update skip locked
  limit 1;

  if v_other is null then
    return query select 'queued'::text,null::uuid;
    return;
  end if;

  insert into public.chat_sessions(participant_a,participant_b,status,expires_at)
  values (v_user,v_other,'active',now()+interval '24 hours')
  returning id into v_session;
  delete from public.match_queue q where q.user_id in (v_user,v_other);
  return query select 'matched'::text,v_session;
end;
$$;
revoke all on function public.start_fanger_match() from public,anon;
grant execute on function public.start_fanger_match() to authenticated;

create or replace function public.end_fanger_match(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  update public.chat_sessions s set status='ended',ended_at=now()
  where s.id=p_session_id and s.status='active'
    and v_user in (s.participant_a,s.participant_b);
  return found;
end;
$$;
revoke all on function public.end_fanger_match(uuid) from public,anon;
grant execute on function public.end_fanger_match(uuid) to authenticated;

-- Realtime only emits chat message changes; RLS still governs who may read them.
alter publication supabase_realtime add table public.chat_messages;

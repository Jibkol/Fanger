-- FANGER staging: client-compatible matchmaking wrapper, active-chat lookup, presence heartbeat,
-- reactions, idle-session cleanup, and a grant tightening. Additive and non-destructive.

-- 1. Client entry point wrapping the staging queue function (client expects result = matched|queued).
create or replace function public.start_fanger_match()
returns table(result text, session_id uuid)
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); r record;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select * into r from public.join_fanger_match_queue();
  return query select case when r.status = 'matched' then 'matched' else 'queued' end::text, r.session_id;
end $$;
revoke all on function public.start_fanger_match() from public, anon;
grant execute on function public.start_fanger_match() to authenticated;

-- 2. Presence (no client grants; written only through heartbeat).
create table if not exists public.chat_presence (
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_seen timestamptz not null default now(),
  primary key (session_id, user_id)
);
alter table public.chat_presence enable row level security;
revoke all on public.chat_presence from anon, authenticated;

create or replace function public.heartbeat_fanger_chat(p_session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not exists (select 1 from public.chat_sessions s where s.id = p_session_id and s.status = 'active'
      and s.expires_at > now() and v_user in (s.participant_a, s.participant_b)) then
    return false;
  end if;
  insert into public.chat_presence (session_id, user_id, last_seen) values (p_session_id, v_user, now())
  on conflict (session_id, user_id) do update set last_seen = now();
  return true;
end $$;
revoke all on function public.heartbeat_fanger_chat(uuid) from public, anon;
grant execute on function public.heartbeat_fanger_chat(uuid) to authenticated;

-- 3. Refresh/reconnect recovery lookup. Never creates or reactivates a session.
create or replace function public.fanger_lookup_active_chat(p_hint uuid default null)
returns table(result text, session_id uuid, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_s public.chat_sessions%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select s.* into v_s from public.chat_sessions s
   where v_user in (s.participant_a, s.participant_b) and s.status = 'active' and s.expires_at > now()
   order by s.created_at desc limit 1;
  if found then return query select 'active'::text, v_s.id, v_s.expires_at; return; end if;
  if p_hint is not null then
    select s.* into v_s from public.chat_sessions s where s.id = p_hint and v_user in (s.participant_a, s.participant_b);
    if found then return query select 'ended'::text, v_s.id, v_s.expires_at; return; end if;
  end if;
  return query select 'none'::text, null::uuid, null::timestamptz;
end $$;
revoke all on function public.fanger_lookup_active_chat(uuid) from public, anon;
grant execute on function public.fanger_lookup_active_chat(uuid) to authenticated;

-- 4. Reactions.
create table if not exists public.chat_message_reactions (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  emoji text not null check (emoji in ('⚽','💙','❤️','😂','🔥','👏','🐐','😭','🤝','🏆','💀','😍')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists chat_reactions_session_idx on public.chat_message_reactions(session_id, message_id);
alter table public.chat_message_reactions enable row level security;
drop policy if exists reactions_read_participant on public.chat_message_reactions;
create policy reactions_read_participant on public.chat_message_reactions for select to authenticated using (
  exists (select 1 from public.chat_sessions s where s.id = session_id and auth.uid() in (s.participant_a, s.participant_b)));
revoke all on public.chat_message_reactions from anon;
revoke insert, update, delete on public.chat_message_reactions from authenticated;
grant select on public.chat_message_reactions to authenticated;

create or replace function public.set_fanger_reaction(p_session_id uuid, p_message_id uuid, p_emoji text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_emoji is not null and p_emoji not in ('⚽','💙','❤️','😂','🔥','👏','🐐','😭','🤝','🏆','💀','😍') then
    raise exception 'Invalid reaction' using errcode = '22023'; end if;
  perform 1 from public.chat_sessions s where s.id = p_session_id and s.status = 'active' and s.expires_at > now()
    and v_user in (s.participant_a, s.participant_b) for update;
  if not found then raise exception 'Active conversation required' using errcode = '42501'; end if;
  if not exists (select 1 from public.chat_messages m where m.id = p_message_id and m.session_id = p_session_id) then
    raise exception 'Message not found in conversation' using errcode = '23514'; end if;
  if p_emoji is null then
    delete from public.chat_message_reactions where message_id = p_message_id and user_id = v_user;
  else
    insert into public.chat_message_reactions (message_id, user_id, session_id, emoji)
    values (p_message_id, v_user, p_session_id, p_emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
  return true;
end $$;
revoke all on function public.set_fanger_reaction(uuid, uuid, text) from public, anon;
grant execute on function public.set_fanger_reaction(uuid, uuid, text) to authenticated;

alter table public.chat_message_reactions replica identity full;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_message_reactions') then
    alter publication supabase_realtime add table public.chat_message_reactions;
  end if;
end $$;

-- 5. Cleanup also ends sessions where nobody has been seen for 10 minutes.
create or replace function public.cleanup_fanger_chat() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.match_queue where expires_at <= now();
  update public.chat_sessions s set status = 'ended', ended_at = coalesce(s.ended_at, now())
   where s.status = 'active' and s.created_at < now() - interval '10 minutes'
     and not exists (select 1 from public.chat_presence p where p.session_id = s.id and p.last_seen > now() - interval '10 minutes');
  update public.chat_sessions set status = 'expired', ended_at = coalesce(ended_at, now())
   where status = 'active' and expires_at <= now();
  delete from public.chat_messages where expires_at <= now();
end $$;
revoke all on function public.cleanup_fanger_chat() from public, anon, authenticated;

-- 6. Event-trigger helper must not be callable through the API.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

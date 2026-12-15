-- Local migration: review and test on an isolated Supabase project before application.
-- This does not implement the separate continuity/recovery work.
alter table public.chat_messages add column if not exists reply_to_message_id uuid references public.chat_messages(id) on delete set null;
create index if not exists chat_messages_reply_idx on public.chat_messages(reply_to_message_id) where reply_to_message_id is not null;

create or replace function public.fanger_validate_reply() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.reply_to_message_id is not null and not exists (
    select 1 from public.chat_messages m where m.id=new.reply_to_message_id and m.session_id=new.session_id
  ) then raise exception 'Reply target must belong to the same conversation' using errcode='23514'; end if;
  return new;
end $$;
drop trigger if exists fanger_validate_reply on public.chat_messages;
create trigger fanger_validate_reply before insert or update of reply_to_message_id,session_id on public.chat_messages
for each row execute function public.fanger_validate_reply();

create table if not exists public.chat_message_reactions (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  emoji text not null check (emoji in ('⚽','💙','❤️','😂','🔥','👏','🐐','😭','🤝','🏆','💀','😍')),
  created_at timestamptz not null default now(),
  primary key(message_id,user_id)
);
create index if not exists chat_reactions_session_idx on public.chat_message_reactions(session_id,message_id);
alter table public.chat_message_reactions enable row level security;
create policy reactions_read_participant on public.chat_message_reactions for select to authenticated using (
  exists(select 1 from public.chat_sessions s where s.id=session_id and auth.uid() in (s.participant_a,s.participant_b))
);
revoke insert,update,delete on public.chat_message_reactions from anon,authenticated;

create or replace function public.set_fanger_reaction(p_session_id uuid,p_message_id uuid,p_emoji text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_emoji is not null and p_emoji not in ('⚽','💙','❤️','😂','🔥','👏','🐐','😭','🤝','🏆','💀','😍') then
    raise exception 'Invalid reaction' using errcode='22023';
  end if;
  perform 1 from public.chat_sessions s where s.id=p_session_id and s.status='active' and s.expires_at>now()
    and v_user in(s.participant_a,s.participant_b) for update;
  if not found then raise exception 'Active conversation required' using errcode='42501'; end if;
  if not exists(select 1 from public.chat_messages m where m.id=p_message_id and m.session_id=p_session_id) then
    raise exception 'Message not found in conversation' using errcode='23514'; end if;
  if p_emoji is null then
    delete from public.chat_message_reactions where message_id=p_message_id and user_id=v_user;
  else
    insert into public.chat_message_reactions(message_id,user_id,session_id,emoji)
    values(p_message_id,v_user,p_session_id,p_emoji)
    on conflict(message_id,user_id) do update set emoji=excluded.emoji,created_at=now();
  end if;
  return true;
end $$;
revoke all on function public.set_fanger_reaction(uuid,uuid,text) from public,anon;
grant execute on function public.set_fanger_reaction(uuid,uuid,text) to authenticated;

alter table public.safety_reports add column if not exists reported_user_id uuid references auth.users(id) on delete set null;
-- Existing reports remain intact. One report per reporter per conversation is enforced
-- by a transaction-scoped lock and lookup, without deleting historical duplicates.
create or replace function public.submit_fanger_report(p_session_id uuid,p_category text,p_details text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_user uuid:=auth.uid(); v_other uuid; v_status text;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_category not in ('harassment','hate_speech','sexual_content','threat','spam','other') then
    raise exception 'Invalid category' using errcode='22023'; end if;
  if char_length(coalesce(p_details,''))>1000 then raise exception 'Explanation too long' using errcode='22023'; end if;
  select case when s.participant_a=v_user then s.participant_b else s.participant_a end,s.status
    into v_other,v_status from public.chat_sessions s
    where s.id=p_session_id and v_user in (s.participant_a,s.participant_b) for update;
  if not found then raise exception 'Conversation not found' using errcode='42501'; end if;
  if exists(select 1 from public.safety_reports r where r.session_id=p_session_id and r.reporter_id=v_user) then return 'already_submitted'; end if;
  if v_status<>'active' then raise exception 'Conversation is no longer active' using errcode='P0001'; end if;
  insert into public.safety_reports(session_id,reporter_id,reported_user_id,category,details)
    values(p_session_id,v_user,v_other,case when p_category='hate_speech' then 'harassment' else p_category end,
      nullif(left(concat_ws(' ',case when p_category='hate_speech' then '[Hate speech]' end,nullif(btrim(p_details),'')),1000),''));
  update public.chat_sessions set status='reported',ended_at=now() where id=p_session_id and status='active';
  return 'submitted';
end $$;
revoke all on function public.submit_fanger_report(uuid,text,text) from public,anon;
grant execute on function public.submit_fanger_report(uuid,text,text) to authenticated;
-- All new reports must go through the participant-validated RPC.
drop policy if exists reports_create_self on public.safety_reports;

alter table public.chat_message_reactions replica identity full;
do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_message_reactions') then
    alter publication supabase_realtime add table public.chat_message_reactions;
  end if;
end $$;
-- Moderators and owners only; analysts do not gain access to reports or chat.
create policy safety_reports_moderation_read on public.safety_reports for select to authenticated using (
  (auth.jwt()->>'aal') = 'aal2' and exists(select 1 from public.owner_roles r where r.user_id=auth.uid() and r.role in ('owner','moderator'))
);

-- Online count (counts only; no identities) and participant-only typing broadcasts.
create or replace function public.get_fanger_active_count()
returns integer language sql security definer stable set search_path = '' as $$
  select count(*)::int from (
    select user_id from public.chat_presence where last_seen > now() - interval '2 minutes'
    union
    select user_id from public.match_queue where expires_at > now()
  ) t
$$;
revoke all on function public.get_fanger_active_count() from public, anon;
grant execute on function public.get_fanger_active_count() to authenticated;

-- Typing indicators use private Realtime broadcast on topic typing:<session id>; only the two participants may join.
drop policy if exists fanger_typing_receive on realtime.messages;
create policy fanger_typing_receive on realtime.messages for select to authenticated using (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) like 'typing:%'
  and exists (select 1 from public.chat_sessions s
    where s.id::text = substr((select realtime.topic()), 8) and auth.uid() in (s.participant_a, s.participant_b)));
drop policy if exists fanger_typing_send on realtime.messages;
create policy fanger_typing_send on realtime.messages for insert to authenticated with check (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) like 'typing:%'
  and exists (select 1 from public.chat_sessions s
    where s.id::text = substr((select realtime.topic()), 8) and auth.uid() in (s.participant_a, s.participant_b)));

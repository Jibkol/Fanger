-- Staging: delete conversations when a chat ends.
-- Policy chosen by the product owner: conversations are wiped once the
-- 30-minute recovery window closes; the 24-hour expiry stays as backstop.
-- Reports keep their 90-day retention (safety review). The purge also runs
-- lazily on every chat end, and every 10 minutes while pg_cron is available.

-- 1. Purge: expired messages (24h backstop), expired sessions (cascades their
--    messages), stale match-queue rows, and reports past their 90-day window.
--    Optional chat tables are cleaned when present. Never touches profiles.
create or replace function public.purge_expired_fanger_data()
returns table(deleted_messages bigint, deleted_sessions bigint, deleted_reports bigint)
language plpgsql security definer set search_path = ''
as $$
declare
  m bigint := 0;
  s bigint := 0;
  r bigint := 0;
begin
  if to_regclass('public.chat_message_reactions') is not null then
    execute 'delete from public.chat_message_reactions r using public.chat_sessions s where r.session_id = s.id and s.expires_at <= clock_timestamp()';
    execute 'delete from public.chat_message_reactions r using public.chat_messages m where r.message_id = m.id and m.expires_at <= clock_timestamp()';
  end if;
  if to_regclass('public.chat_recovery_requests') is not null then
    execute 'delete from public.chat_recovery_requests where expires_at <= clock_timestamp()';
  end if;
  delete from public.chat_messages where expires_at <= clock_timestamp();
  get diagnostics m = row_count;
  delete from public.chat_sessions where expires_at <= clock_timestamp();
  get diagnostics s = row_count;
  delete from public.match_queue where expires_at <= clock_timestamp();
  delete from public.safety_reports where expires_at <= clock_timestamp();
  get diagnostics r = row_count;
  return query select m, s, r;
end;
$$;
revoke all on function public.purge_expired_fanger_data() from public, anon, authenticated;

-- 2. Deliberate Skip/End schedules conversation deletion at end + 30 minutes
--    (the recovery window), then lazily purges anything already past its window.
create or replace function public.end_fanger_match(p_session_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_ended boolean; begin
 if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
 update public.chat_sessions s set status='ended',ended_at=now(),expires_at=now()+interval '30 minutes' where s.id=p_session_id and s.status='active' and v_user in (s.participant_a,s.participant_b);
 v_ended := found;
 perform public.purge_expired_fanger_data();
 return v_ended;
end $$;

-- 3. Reporting also ends the chat; the conversation is deleted after the same window.
create or replace function public.submit_fanger_report(p_session_id uuid,p_category text,p_details text default null)
returns text language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_other uuid; v_status text;
begin
 if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_category is null or p_category not in ('harassment','hate_speech','sexual_content','threat','spam','other') then raise exception 'Invalid category' using errcode='22023'; end if;
 if char_length(coalesce(p_details,''))>1000 then raise exception 'Explanation too long' using errcode='22023'; end if;
 select case when s.participant_a=v_user then s.participant_b else s.participant_a end,s.status into v_other,v_status from public.chat_sessions s where s.id=p_session_id and v_user in (s.participant_a,s.participant_b) for update;
 if not found then raise exception 'Conversation not found' using errcode='42501'; end if;
 if exists(select 1 from public.safety_reports r where r.session_id=p_session_id and r.reporter_id=v_user) then return 'already_submitted'; end if;
 if v_status<>'active' then raise exception 'Conversation is no longer active' using errcode='P0001'; end if;
 insert into public.safety_reports(session_id,reporter_id,reported_user_id,category,details) values(p_session_id,v_user,v_other,case when p_category='hate_speech' then 'harassment' else p_category end,nullif(left(concat_ws(' ',case when p_category='hate_speech' then '[Hate speech]' end,nullif(btrim(p_details),'')),1000),''));
 update public.chat_sessions set status='reported',ended_at=now(),expires_at=now()+interval '30 minutes' where id=p_session_id and status='active';
 perform public.purge_expired_fanger_data();
 return 'submitted';
end $$;
revoke all on function public.end_fanger_match(uuid),public.submit_fanger_report(uuid,text,text) from public,anon;
grant execute on function public.end_fanger_match(uuid),public.submit_fanger_report(uuid,text,text) to authenticated;

-- 4. Schedule the purge every 10 minutes and run it once now. If pg_cron is
--    unavailable the migration still applies; deletion then runs lazily on
--    chat-end events and via the manual purge function until a scheduler exists.
do $$
declare v_job bigint;
begin
  if not exists(select 1 from pg_extension where extname='pg_cron') then
    begin
      execute 'create extension if not exists pg_cron';
    exception when others then
      raise notice 'FANGER: pg_cron unavailable (%) - automatic purge not scheduled', sqlerrm;
    end;
  end if;
  if exists(select 1 from pg_extension where extname='pg_cron') then
    select jobid into v_job from cron.job where jobname = 'fanger-expired-data-purge' limit 1;
    if v_job is not null then perform cron.unschedule(v_job); end if;
    perform cron.schedule('fanger-expired-data-purge', '*/10 * * * *', 'select public.purge_expired_fanger_data()');
    perform public.purge_expired_fanger_data();
    raise notice 'FANGER: automatic purge scheduled every 10 minutes';
  else
    raise notice 'FANGER: purge installed; scheduler unavailable';
  end if;
end $$;

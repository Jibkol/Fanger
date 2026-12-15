-- Candidate for staging; retention cleanup and moderation access not configured here.
create table public.safety_reports (
 id uuid primary key default gen_random_uuid(),
 session_id uuid references public.chat_sessions(id) on delete set null,
 reporter_id uuid not null references auth.users(id) on delete cascade,
 reported_user_id uuid not null references auth.users(id) on delete cascade,
 category text not null check (category in ('harassment','spam','threat','sexual_content','other')),
 details text check(details is null or char_length(details)<=1000),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '90 days'),
 unique(session_id,reporter_id), check(reporter_id<>reported_user_id)
);
alter table public.safety_reports enable row level security;
revoke all on public.safety_reports from public,anon,authenticated;
create function public.submit_fanger_report(p_session_id uuid,p_category text,p_details text default null)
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
 update public.chat_sessions set status='reported',ended_at=now() where id=p_session_id and status='active';
 return 'submitted';
end $$;
revoke all on function public.submit_fanger_report(uuid,text,text) from public,anon;
grant execute on function public.submit_fanger_report(uuid,text,text) to authenticated;

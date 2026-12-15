-- Supporting RPCs for the authenticated chat client. Apply only after review to the dedicated Fanger project.
-- These do not expose the private match queue or allow clients to create match pairs.

create or replace function public.get_fanger_match_partner(p_session_id uuid)
returns table(nickname text, primary_club text)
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
  return query
  select p.nickname, p.primary_club
  from public.chat_sessions s
  join public.profiles p on p.user_id = case
    when s.participant_a = v_user then s.participant_b
    else s.participant_a
  end
  where s.id = p_session_id
    and s.status = 'active'
    and s.expires_at > now()
    and v_user in (s.participant_a, s.participant_b);
end;
$$;
revoke all on function public.get_fanger_match_partner(uuid) from public, anon;
grant execute on function public.get_fanger_match_partner(uuid) to authenticated;

create or replace function public.leave_fanger_match_queue()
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
  delete from public.match_queue q where q.user_id = v_user;
  return found;
end;
$$;
revoke all on function public.leave_fanger_match_queue() from public, anon;
grant execute on function public.leave_fanger_match_queue() to authenticated;

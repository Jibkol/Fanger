-- Partner country in the chat header (fixes "Country unavailable").
-- profiles never stored country; the partner RPC never returned it. Additive only.
-- Apply to the dedicated Fanger Supabase project only.

alter table public.profiles add column if not exists country text;
alter table public.profiles add column if not exists country_identity text;

-- Return type changes, so drop-and-create (create or replace cannot change returns).
drop function if exists public.get_fanger_match_partner(uuid);
create function public.get_fanger_match_partner(p_session_id uuid)
returns table(nickname text, primary_club text, country text, country_identity text)
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); begin
 if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
 return query select p.nickname, p.primary_club, p.country, p.country_identity from public.profiles p
 join public.chat_sessions s on p.user_id = case when s.participant_a = v_user then s.participant_b else s.participant_a end
 where s.id = p_session_id and s.status = 'active' and s.expires_at > now() and v_user in (s.participant_a, s.participant_b);
end $$;
revoke all on function public.get_fanger_match_partner(uuid) from public, anon;
grant execute on function public.get_fanger_match_partner(uuid) to authenticated;

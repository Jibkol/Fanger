-- Privacy-preserving owner aggregate for optional GOAT choice by primary club.
-- Local source only. Review and test in staging before applying; do not apply to production without approval.
-- The function returns grouped counts only, suppresses cells below five, and never returns profile IDs or chat data.

create or replace function public.get_owner_club_goat_counts()
returns table(club_name text, goat_choice text, fan_count bigint)
language sql
security definer
set search_path = ''
as $$
  select btrim(p.primary_club) as club_name,
         btrim(p.goat_choice) as goat_choice,
         count(*)::bigint as fan_count
  from public.profiles p
  where btrim(p.goat_choice) in ('Lionel Messi', 'Cristiano Ronaldo', 'Diego Maradona', 'Pelé')
    and p.primary_club is not null
    and btrim(p.primary_club) <> ''
  group by btrim(p.primary_club), btrim(p.goat_choice)
  having count(*) >= 5
  order by btrim(p.primary_club), btrim(p.goat_choice);
$$;

revoke all on function public.get_owner_club_goat_counts() from public, anon, authenticated;
grant execute on function public.get_owner_club_goat_counts() to service_role;
comment on function public.get_owner_club_goat_counts() is
  'Returns club by GOAT-choice aggregate cells of at least five profiles; no profile identifiers or messages.';

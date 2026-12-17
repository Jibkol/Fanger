-- Privacy-safe fan counts: "how many Chelsea fans are from Nigeria?" without keeping anyone's data.
-- The ONLY thing stored is an anonymous aggregate counter per club + country.
-- No user id, no account link, no per-person row, no timestamps per person — nothing to leak.
-- Display rule (owner analytics, when built): never show a cell below 5 ("about N" labels only).
begin;

create table if not exists public.fan_club_country_counts (
  club_name text not null,
  country_label text not null,
  fans bigint not null default 0,
  updated_at timestamptz not null default now(),
  constraint fan_club_country_counts_club_name_check check (club_name <> '' and length(club_name) <= 120),
  constraint fan_club_country_counts_country_label_check check (country_label <> '' and length(country_label) <= 64),
  constraint fan_club_country_counts_fans_check check (fans >= 0),
  primary key (club_name, country_label)
);

alter table public.fan_club_country_counts enable row level security;
-- Clients never read or write the table directly.
revoke all on public.fan_club_country_counts from public, anon, authenticated;

-- One anonymous increment. The device enforces once-per-device locally; the server stores no identifier.
create or replace function public.register_fan_club_country(p_club_name text, p_country_label text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club text := nullif(btrim(coalesce(p_club_name, '')), '');
  v_country text := nullif(btrim(coalesce(p_country_label, '')), '');
begin
  if v_club is null or v_country is null then
    return;
  end if;
  if length(v_club) > 120 or length(v_country) > 64 then
    return;
  end if;
  insert into public.fan_club_country_counts (club_name, country_label, fans)
  values (v_club, v_country, 1)
  on conflict (club_name, country_label)
  do update set fans = public.fan_club_country_counts.fans + 1, updated_at = now();
end;
$$;

revoke all on function public.register_fan_club_country(text, text) from public, anon;
grant execute on function public.register_fan_club_country(text, text) to authenticated;

commit;

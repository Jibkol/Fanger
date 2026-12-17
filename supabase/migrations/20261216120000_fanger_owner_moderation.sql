-- Owner / moderation foundation (staging). Server-side only: no client grants.
create table if not exists public.owner_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','moderator','analyst')),
  created_at timestamptz not null default now()
);
create table if not exists public.owner_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 120),
  target_type text,
  target_id text,
  created_at timestamptz not null default now()
);
create index if not exists owner_audit_log_created_idx on public.owner_audit_log(created_at desc);
alter table public.owner_roles enable row level security;
alter table public.owner_audit_log enable row level security;
revoke all on public.owner_roles, public.owner_audit_log from anon, authenticated;
grant select on public.owner_roles to service_role;
grant select, insert on public.owner_audit_log to service_role;

alter table public.safety_reports
  add column if not exists review_status text not null default 'open' check (review_status in ('open','reviewed','dismissed','actioned')),
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewer_note text check (reviewer_note is null or char_length(reviewer_note) <= 500);
create index if not exists safety_reports_status_idx on public.safety_reports(review_status, created_at desc);
grant select, update on public.safety_reports to service_role;

create or replace function public.get_owner_club_goat_counts()
returns table(club_name text, goat_choice text, fan_count bigint)
language sql security definer set search_path = '' as $$
  select btrim(p.primary_club), btrim(p.goat_choice), count(*)::bigint
  from public.profiles p
  where btrim(p.goat_choice) in ('Lionel Messi','Cristiano Ronaldo','Diego Maradona','Pelé')
    and p.primary_club is not null and btrim(p.primary_club) <> ''
  group by btrim(p.primary_club), btrim(p.goat_choice)
  having count(*) >= 5
  order by 1, 2;
$$;
revoke all on function public.get_owner_club_goat_counts() from public, anon, authenticated;
grant execute on function public.get_owner_club_goat_counts() to service_role;
create unique index if not exists owner_roles_single_owner on public.owner_roles(role) where role = 'owner';

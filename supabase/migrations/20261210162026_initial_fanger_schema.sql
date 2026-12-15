-- Fanger initial schema. Applied to the dedicated Fanger Supabase project (eu-west-1).
-- Supabase migration version: 20261210162026. Do not apply to unrelated projects.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 28),
  primary_club text not null check (char_length(primary_club) between 1 and 80),
  favourite_player text not null check (char_length(favourite_player) between 1 and 80),
  goat_choice text check (goat_choice is null or char_length(goat_choice) <= 80),
  years_supported text check (years_supported is null or char_length(years_supported) <= 40),
  why_support text check (why_support is null or char_length(why_support) <= 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  participant_a uuid not null references auth.users(id) on delete cascade,
  participant_b uuid not null references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','ended','expired','reported')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  ended_at timestamptz,
  check (participant_a <> participant_b),
  check (expires_at > created_at)
);
create index if not exists chat_sessions_a_status_idx on public.chat_sessions(participant_a,status,expires_at);
create index if not exists chat_sessions_b_status_idx on public.chat_sessions(participant_b,status,expires_at);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists chat_messages_session_created_idx on public.chat_messages(session_id,created_at);
create index if not exists chat_messages_expiry_idx on public.chat_messages(expires_at);

create table if not exists public.safety_reports (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.chat_sessions(id) on delete set null,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('harassment','spam','threat','sexual_content','other')),
  details text check (details is null or char_length(details) <= 1000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days')
);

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

alter table public.profiles enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.safety_reports enable row level security;
alter table public.owner_roles enable row level security;
alter table public.owner_audit_log enable row level security;

-- A fan can read and edit only their own profile. Matching disclosure must go through a trusted server function.
drop policy if exists profiles_read_self on public.profiles;
create policy profiles_read_self on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists profiles_delete_self on public.profiles;
create policy profiles_delete_self on public.profiles for delete to authenticated using ((select auth.uid()) = user_id);

-- Clients cannot create or alter match pairs. Trusted server-side matching owns those writes.
drop policy if exists sessions_read_participant on public.chat_sessions;
create policy sessions_read_participant on public.chat_sessions for select to authenticated using ((select auth.uid()) in (participant_a,participant_b));

-- A participant may read session messages; clients may send only as themselves into an active session.
drop policy if exists messages_read_participant on public.chat_messages;
create policy messages_read_participant on public.chat_messages for select to authenticated using (
  exists (select 1 from public.chat_sessions s where s.id=session_id and (select auth.uid()) in (s.participant_a,s.participant_b))
);
drop policy if exists messages_send_as_participant on public.chat_messages;
create policy messages_send_as_participant on public.chat_messages for insert to authenticated with check (
  sender_id=(select auth.uid()) and exists (
    select 1 from public.chat_sessions s where s.id=session_id and s.status='active'
      and s.expires_at>now() and (select auth.uid()) in (s.participant_a,s.participant_b)
  )
);

-- A reporter can create a report. Report contents are not readable by ordinary users.
drop policy if exists reports_create_self on public.safety_reports;
create policy reports_create_self on public.safety_reports for insert to authenticated with check (
  reporter_id=(select auth.uid()) and (session_id is null or exists (
    select 1 from public.chat_sessions s where s.id=session_id and (select auth.uid()) in (s.participant_a,s.participant_b)
  ))
);

-- Owner access depends on a trusted role row. MFA must also be enforced by the auth/application layer.
drop policy if exists owner_roles_read_self on public.owner_roles;
create policy owner_roles_read_self on public.owner_roles for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists audit_log_owner_read on public.owner_audit_log;
create policy audit_log_owner_read on public.owner_audit_log for select to authenticated using (
  exists (select 1 from public.owner_roles r where r.user_id=(select auth.uid()) and r.role='owner')
);

-- Purging is intentionally manual until a reviewed scheduler and retention policy are selected.
create or replace function public.purge_expired_fanger_data()
returns table(deleted_messages bigint, deleted_sessions bigint, deleted_reports bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  m bigint := 0;
  s bigint := 0;
  r bigint := 0;
begin
  delete from public.chat_messages where expires_at <= now();
  get diagnostics m = row_count;
  delete from public.chat_sessions where expires_at <= now();
  get diagnostics s = row_count;
  delete from public.safety_reports where expires_at <= now();
  get diagnostics r = row_count;
  return query select m,s,r;
end;
$$;
revoke all on function public.purge_expired_fanger_data() from public, anon, authenticated;
-- Grant execute to service_role only in the dedicated project after deployment review.

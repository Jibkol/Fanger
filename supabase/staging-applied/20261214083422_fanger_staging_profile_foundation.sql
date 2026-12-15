-- Staging-only first increment based on the existing initial FANGER profiles schema. Anonymous sign-in remains disabled.
create extension if not exists pgcrypto;
create table public.profiles (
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
alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
create policy profiles_read_self on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy profiles_insert_self on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy profiles_update_self on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy profiles_delete_self on public.profiles for delete to authenticated using ((select auth.uid()) = user_id);

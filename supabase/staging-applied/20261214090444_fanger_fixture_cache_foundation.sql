-- RECONSTRUCTED from locally tested draft; semantics match submitted foundation, formatting/comments differ.
create table public.fixture_tracked_clubs (
  provider_team_id bigint primary key check(provider_team_id > 0), display_name text not null,
  verified_senior_mens boolean not null default false, enabled boolean not null default false
);
create table public.fixture_cache (
  provider_fixture_id bigint primary key check(provider_fixture_id > 0), kickoff_at timestamptz not null,
  home_team_id bigint not null, away_team_id bigint not null, competition_id bigint,
  payload jsonb not null, fetched_at timestamptz not null default now()
);
create index fixture_cache_kickoff_idx on public.fixture_cache(kickoff_at);
create index fixture_cache_home_idx on public.fixture_cache(home_team_id,kickoff_at);
create index fixture_cache_away_idx on public.fixture_cache(away_team_id,kickoff_at);
create table public.fixture_cache_coverage (utc_date date primary key, completed_at timestamptz not null, mapping_version text not null);
-- Configuration is operator-managed; there is no inferred reset time or automatic rollover.
create table public.fixture_quota_window (
  id boolean primary key default true check(id), starts_at timestamptz not null, ends_at timestamptz not null,
  request_limit integer not null check(request_limit >= 0), reserved integer not null default 0 check(reserved >= 0),
  paused boolean not null default true, check(ends_at > starts_at), check(reserved <= request_limit)
);
create table public.fixture_sync_runs (
  id uuid primary key default gen_random_uuid(), utc_date date not null, started_at timestamptz not null default now(),
  completed_at timestamptz, state text not null check(state in ('running','success','failed','expired')),
  lease_until timestamptz not null, error_code text
);
create unique index fixture_one_running_date on public.fixture_sync_runs(utc_date) where state='running';
create table public.fixture_audit (id bigint generated always as identity primary key, at timestamptz not null default now(), event text not null, run_id uuid, details jsonb not null default '{}'::jsonb);
alter table public.fixture_tracked_clubs enable row level security;
alter table public.fixture_cache enable row level security;
alter table public.fixture_cache_coverage enable row level security;
alter table public.fixture_quota_window enable row level security;
alter table public.fixture_sync_runs enable row level security;
alter table public.fixture_audit enable row level security;
revoke all on public.fixture_tracked_clubs,public.fixture_cache,public.fixture_cache_coverage,public.fixture_quota_window,public.fixture_sync_runs,public.fixture_audit from public,anon,authenticated;
grant select on public.fixture_tracked_clubs,public.fixture_cache,public.fixture_cache_coverage to service_role;

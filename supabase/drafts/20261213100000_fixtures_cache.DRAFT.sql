-- DRAFT ONLY. SECURITY_REVIEW_STATUS: UNVERIFIED. NOT IN MIGRATION CHAIN.
-- Requires independent security review, backup/restore/rollback verification, and staging approval.
-- No public policies: service-side access only until effective privileges and owner controls reviewed.
create table public.fixture_tracked_clubs (
  id bigint generated always as identity primary key,
  display_name text not null,
  provider text not null,
  provider_team_id bigint not null,
  verified_senior_mens boolean not null default false,
  enabled boolean not null default false,
  unique(provider, provider_team_id)
);
create table public.fixture_cache (
  provider text not null,
  provider_fixture_id bigint not null,
  kickoff_at timestamptz,
  home_team_id bigint not null,
  away_team_id bigint not null,
  competition_id bigint,
  payload jsonb not null,
  fetched_at timestamptz not null,
  primary key(provider, provider_fixture_id)
);
create index fixture_cache_kickoff_idx on public.fixture_cache(kickoff_at);
create index fixture_cache_home_idx on public.fixture_cache(home_team_id,kickoff_at);
create index fixture_cache_away_idx on public.fixture_cache(away_team_id,kickoff_at);
create table public.fixture_sync_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  outcome text not null,
  error_code text,
  quota_remaining integer
);
alter table public.fixture_tracked_clubs enable row level security;
alter table public.fixture_cache enable row level security;
alter table public.fixture_sync_runs enable row level security;
revoke all on public.fixture_tracked_clubs, public.fixture_cache, public.fixture_sync_runs from public, anon, authenticated;
-- Review sequence privileges, inherited role membership, service role scope, locking,
-- retention, policies, sensitive provider terms and actual upsert/sync before using.
-- Completeness requires an atomic sync that commits fixtures and the exact UTC-day
-- coverage record together, using a verified mapping version; this remains unimplemented.
create table public.fixture_cache_coverage (
  utc_date date primary key,
  completed_at timestamptz not null,
  mapping_version text not null
);
alter table public.fixture_cache_coverage enable row level security;
revoke all on public.fixture_cache_coverage from public, anon, authenticated;

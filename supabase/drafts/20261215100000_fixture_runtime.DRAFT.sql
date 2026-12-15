-- DRAFT ONLY: UNVERIFIED. Never run on staging/production before independent review and recovery gates.
-- The abort guard is intentional; remove ONLY in an isolated test copy or after formal approval.
do $$ begin raise exception 'UNVERIFIED fixture runtime migration'; end $$;
-- This draft REPLACES, rather than supplements, 20261213100000_fixtures_cache.DRAFT.sql.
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
-- Serialize reservations through the single row. Attempts are not refunded, including unknown outcomes.
create function public.fixture_reserve_request() returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare ok boolean; begin
 update public.fixture_quota_window set reserved=reserved+1 where id and not paused and now()>=starts_at and now()<ends_at and reserved<request_limit returning true into ok;
 return coalesce(ok,false);
end $$;
create function public.fixture_start_sync(p_date date) returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare result uuid; begin
 perform pg_advisory_xact_lock(hashtextextended(p_date::text, 915831));
 update public.fixture_sync_runs set state='expired',completed_at=now(),error_code='lease_expired' where utc_date=p_date and state='running' and lease_until<=now();
 if exists(select 1 from public.fixture_sync_runs where utc_date=p_date and state='running') then return null; end if;
 insert into public.fixture_sync_runs(utc_date,state,lease_until) values(p_date,'running',now()+interval '10 minutes') returning id into result;
 insert into public.fixture_audit(event,run_id,details) values('sync_started',result,jsonb_build_object('date',p_date)); return result;
end $$;
create function public.fixture_finish_sync(p_run uuid,p_rows jsonb,p_mapping text) returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare r public.fixture_sync_runs%rowtype; item jsonb; n integer:=0; begin
 select * into r from public.fixture_sync_runs where id=p_run for update;
 if not found or r.state<>'running' or r.lease_until<=now() then raise exception 'invalid_lease'; end if;
 if jsonb_typeof(p_rows)<>'array' or p_mapping is null or length(p_mapping)<1 or length(p_mapping)>128 then raise exception 'invalid_input'; end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  if (item->>'kickoff')::timestamptz < (r.utc_date::timestamp at time zone 'UTC') or (item->>'kickoff')::timestamptz >= ((r.utc_date+1)::timestamp at time zone 'UTC') then raise exception 'wrong_date'; end if;
  -- A moved fixture makes the old day's coverage uncertain until refreshed.
  delete from public.fixture_cache_coverage c using public.fixture_cache old
   where old.provider_fixture_id=(item->>'id')::bigint and c.utc_date=(old.kickoff_at at time zone 'UTC')::date and c.utc_date<>r.utc_date;
  insert into public.fixture_cache(provider_fixture_id,kickoff_at,home_team_id,away_team_id,competition_id,payload,fetched_at)
  values((item->>'id')::bigint,(item->>'kickoff')::timestamptz,(item->'home'->>'id')::bigint,(item->'away'->>'id')::bigint,nullif(item->'competition'->>'id','')::bigint,item,now())
  on conflict(provider_fixture_id) do update set kickoff_at=excluded.kickoff_at,home_team_id=excluded.home_team_id,away_team_id=excluded.away_team_id,competition_id=excluded.competition_id,payload=excluded.payload,fetched_at=excluded.fetched_at; n:=n+1;
 end loop;
 insert into public.fixture_cache_coverage(utc_date,completed_at,mapping_version) values(r.utc_date,now(),p_mapping) on conflict(utc_date) do update set completed_at=excluded.completed_at,mapping_version=excluded.mapping_version;
 update public.fixture_sync_runs set state='success',completed_at=now() where id=p_run;
 insert into public.fixture_audit(event,run_id,details) values('sync_success',p_run,jsonb_build_object('count',n)); return n;
end $$;
create function public.fixture_fail_sync(p_run uuid,p_code text) returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 update public.fixture_sync_runs set state='failed',completed_at=now(),error_code=left(coalesce(p_code,'failed'),64) where id=p_run and state='running';
 if found then insert into public.fixture_audit(event,run_id,details) values('sync_failed',p_run,jsonb_build_object('code',left(coalesce(p_code,'failed'),64))); end if;
end $$;
alter table public.fixture_tracked_clubs enable row level security;
alter table public.fixture_cache enable row level security;
alter table public.fixture_cache_coverage enable row level security;
alter table public.fixture_quota_window enable row level security;
alter table public.fixture_sync_runs enable row level security;
alter table public.fixture_audit enable row level security;
revoke all on public.fixture_tracked_clubs,public.fixture_cache,public.fixture_cache_coverage,public.fixture_quota_window,public.fixture_sync_runs,public.fixture_audit from public,anon,authenticated;
revoke all on function public.fixture_reserve_request(),public.fixture_start_sync(date),public.fixture_finish_sync(uuid,jsonb,text),public.fixture_fail_sync(uuid,text) from public,anon,authenticated;
grant execute on function public.fixture_reserve_request(),public.fixture_start_sync(date),public.fixture_finish_sync(uuid,jsonb,text),public.fixture_fail_sync(uuid,text) to service_role;
grant select on public.fixture_tracked_clubs,public.fixture_cache,public.fixture_cache_coverage to service_role;
-- Review service_role bypassrls and inherited privileges, scheduler authentication, mapping rollout,
-- quota limits/shared consumers, lease races, transactional coverage and reschedule semantics before use.

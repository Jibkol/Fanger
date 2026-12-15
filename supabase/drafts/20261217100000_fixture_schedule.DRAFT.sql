-- UNVERIFIED DRAFT, do not deploy or remove guard before independent review,
-- backup/PITR, restore rehearsal, rollback and staging authorization gates.
-- pg_cron, pg_net and Vault must already be available and independently reviewed.
-- No provider credential belongs in SQL, Vault scheduler secrets or cron.job text.
-- net's request queue transiently stores an authorization header; its grants,
-- logs, retention and backup implications MUST be independently reviewed.
do $$ begin raise exception 'UNVERIFIED fixture scheduling migration'; end $$;

create schema if not exists fanger_private;
revoke all on schema fanger_private from public, anon, authenticated, service_role;

-- Intended only for the pg_cron job owner. Does not accept an arbitrary URL or body.
-- Vault secret fanger_fixture_sync_secret must equal the independent Edge Function
-- secret FIXTURE_SYNC_SECRET; it is NOT the Highlightly API key.
create function fanger_private.enqueue_fixture_sync() returns bigint
language plpgsql security definer set search_path=pg_catalog as $$
declare v_secret text; v_count integer; v_request bigint;
begin
 select count(*), min(decrypted_secret) into v_count, v_secret
 from vault.decrypted_secrets where name = 'fanger_fixture_sync_secret';
 if v_count <> 1 or v_secret is null or length(v_secret) < 32 or length(v_secret) > 512 then
  raise exception 'fixture scheduler unavailable';
 end if;
 select net.http_post(
   url := 'https://osbybpdzrvgzxzfvubad.supabase.co/functions/v1/fixture-sync',
   headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || v_secret),
   body := '{}'::jsonb,
   timeout_milliseconds := 10000
 ) into v_request;
 return v_request;
end $$;
revoke all on function fanger_private.enqueue_fixture_sync() from public, anon, authenticated, service_role;

-- The pg_cron owner requires EXECUTE on this function and access to pg_net/Vault.
-- This is an initial proposal, not a quota guarantee; the atomic quota guard is
-- still mandatory and must account for other Highlightly consumers.
select cron.schedule('fanger-fixture-sync', '0 */2 * * *',
 'select fanger_private.enqueue_fixture_sync();');
-- Rollback requires an independently reviewed procedure: unschedule only the exact
-- job, verify no request is in flight, then revoke/drop the reviewed function.

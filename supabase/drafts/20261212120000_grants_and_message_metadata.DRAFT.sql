-- NON-EXECUTABLE SECURITY DESIGN: NOT A MIGRATION. DO NOT APPLY.
-- Requires isolated Supabase testing, peer security review, pre-change privilege
-- snapshot and explicit approval. The guard below is deliberately unconditional.
-- Assumes all five existing numbered migrations and a reviewed secure-send RPC
-- migration have been applied in an isolated environment. This draft does not
-- enable messaging on its own; reporting also requires submit_fanger_report.
begin;
do $$ begin raise exception 'UNREVIEWED DRAFT: do not execute'; end $$;

-- Reject inherited PUBLIC and direct grants on these tables; a reviewer must also
-- inspect role memberships, inherited roles, column grants, schema privileges,
-- default privileges and exposed functions. REVOKE is not sufficient for those.
revoke all privileges on table public.profiles, public.chat_sessions,
 public.chat_messages, public.match_queue, public.safety_reports,
 public.owner_roles, public.owner_audit_log, public.chat_message_reactions
 from public, anon, authenticated;

-- Explicit column grants can survive table-level privilege changes; remove them
-- for server-controlled message fields as well. Other inherited grants are checked
-- below and cause an atomic rollback, not an unsafe attempt to alter shared roles.
revoke insert (id, session_id, sender_id, body, created_at, expires_at, reply_to_message_id, client_message_id)
  on public.chat_messages from public, anon, authenticated;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select on table public.chat_sessions, public.chat_messages,
 public.owner_roles, public.owner_audit_log, public.chat_message_reactions to authenticated;
-- No direct message INSERT: the reviewed server-authorized send RPC is required.
-- If any role membership still confers INSERT on a message column, abort below.
-- No direct queue, report, reaction or session mutation: reviewed RPCs only.
-- service_role permissions are intentionally not altered by this draft.
-- Fail closed if a membership, column grant or other path still gives the client
-- an unintended capability. These checks do not replace review of functions,
-- future objects, role SET privileges or all column-level permissions.
do $$
declare r text; tbl text; priv text; col record;
begin
  foreach r in array array['anon','authenticated'] loop
    foreach tbl in array array['profiles','chat_sessions','chat_messages','match_queue',
      'safety_reports','owner_roles','owner_audit_log','chat_message_reactions'] loop
      foreach priv in array array['TRUNCATE','REFERENCES','TRIGGER'] loop
        if pg_catalog.has_table_privilege(r, format('public.%I', tbl), priv) then
          raise exception 'Unexpected effective % privilege on public.% for role %', priv, tbl, r;
        end if;
      end loop;
      if r='anon' then
        foreach priv in array array['SELECT','INSERT','UPDATE','DELETE'] loop
          if pg_catalog.has_table_privilege(r, format('public.%I', tbl), priv) then
            raise exception 'Unexpected effective % privilege on public.% for role %', priv, tbl, r;
          end if;
        end loop;
      end if;
    end loop;
    for col in select a.attname from pg_catalog.pg_attribute a
      where a.attrelid='public.chat_messages'::regclass and a.attnum>0 and not a.attisdropped loop
      if pg_catalog.has_column_privilege(r, 'public.chat_messages', col.attname, 'INSERT') then
        raise exception 'Unexpected effective INSERT privilege on chat_messages.% for role %', col.attname, r;
      end if;
    end loop;
  end loop;
end $$;
commit;

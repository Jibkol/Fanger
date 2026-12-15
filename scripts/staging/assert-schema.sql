-- Read-only catalog assertions, no application rows. This is NOT an RLS behavior test.
do $$
declare t text; r text; p text; idx text; sig text;
begin
  foreach t in array array['profiles','chat_sessions','chat_messages','match_queue','safety_reports','owner_roles','owner_audit_log','chat_message_reactions'] loop
    if to_regclass('public.'||t) is null then raise exception 'Missing required table %',t; end if;
    if not (select c.relrowsecurity from pg_class c where c.oid=to_regclass('public.'||t)) then raise exception 'RLS disabled for %',t; end if;
    foreach r in array array['anon','authenticated'] loop
      foreach p in array array['TRUNCATE','TRIGGER','REFERENCES'] loop
        if has_table_privilege(r,to_regclass('public.'||t),p) then raise exception 'Unexpected % privilege on % for %',p,t,r; end if;
      end loop;
    end loop;
  end loop;
  for t in select a.attname from pg_attribute a where a.attrelid='public.chat_messages'::regclass and a.attnum>0 and not a.attisdropped loop
    foreach r in array array['anon','authenticated'] loop
      if has_column_privilege(r,'public.chat_messages',t,'INSERT') then raise exception 'Unexpected message INSERT on % for %',t,r; end if;
    end loop;
  end loop;
  foreach idx in array array['chat_sessions_a_status_idx','chat_sessions_b_status_idx','chat_messages_session_created_idx','chat_messages_expiry_idx','match_queue_waiting_idx','chat_messages_reply_idx','chat_reactions_session_idx','chat_messages_sender_client_id_unique'] loop
    if to_regclass('public.'||idx) is null then raise exception 'Missing required index %',idx; end if;
  end loop;
  foreach sig in array array['start_fanger_match()','end_fanger_match(uuid)','leave_fanger_match_queue()','get_fanger_match_partner(uuid)','set_fanger_reaction(uuid,uuid,text)','submit_fanger_report(uuid,text,text)','send_fanger_message(uuid,uuid,text,uuid)'] loop
    if to_regprocedure('public.'||sig) is null then raise exception 'Missing RPC %',sig; end if;
    if has_function_privilege('anon',to_regprocedure('public.'||sig),'EXECUTE') then raise exception 'Unexpected anon EXECUTE on %',sig; end if;
    if not has_function_privilege('authenticated',to_regprocedure('public.'||sig),'EXECUTE') then raise exception 'Missing authenticated EXECUTE on %',sig; end if;
  end loop;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_messages') then raise exception 'Missing message publication'; end if;
end $$;
\echo PASS: limited catalog assertions; run real RLS, RPC, Realtime and concurrency tests separately.

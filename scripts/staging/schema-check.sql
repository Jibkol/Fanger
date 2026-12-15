-- System catalogs only. Does not read application data or credentials.
\pset pager off
\echo === Tables and RLS ===
select c.relname,c.relrowsecurity,c.relforcerowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') order by 1;
\echo === Policies ===
select schemaname,tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname in ('public','storage') order by 1,2,3;
\echo === Effective dangerous privileges ===
select c.relname, has_table_privilege('anon',c.oid,'TRUNCATE') anon_truncate,has_table_privilege('authenticated',c.oid,'TRUNCATE') authenticated_truncate,has_table_privilege('authenticated',c.oid,'REFERENCES') authenticated_references,has_table_privilege('authenticated',c.oid,'TRIGGER') authenticated_trigger from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') order by 1;
\echo === Column INSERT permissions ===
select table_name,column_name,has_column_privilege('anon',format('%I.%I',table_schema,table_name),column_name,'INSERT') anon_insert,has_column_privilege('authenticated',format('%I.%I',table_schema,table_name),column_name,'INSERT') authenticated_insert from information_schema.columns where table_schema='public' and table_name='chat_messages' order by ordinal_position;
\echo === Functions and effective execution rights ===
select p.proname,pg_get_function_identity_arguments(p.oid) args,p.prosecdef,p.proconfig,pg_get_userbyid(p.proowner) owner,has_function_privilege('anon',p.oid,'EXECUTE') anon_exec,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated_exec,has_function_privilege('service_role',p.oid,'EXECUTE') service_exec from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1,2;
\echo === Direct role memberships ===
select member.rolname member,parent.rolname granted_role,m.inherit_option,m.set_option from pg_auth_members m join pg_roles member on member.oid=m.member join pg_roles parent on parent.oid=m.roleid where member.rolname in ('anon','authenticated','service_role') order by 1,2;
\echo === Realtime publication ===
select schemaname,tablename from pg_publication_tables where pubname='supabase_realtime' order by 1,2;
\echo === Supabase migration ledger (if available) ===
select to_regclass('supabase_migrations.schema_migrations') as ledger;
\echo === Public indexes ===
select tablename,indexname,indexdef from pg_indexes where schemaname='public' order by 1,2;
\echo === Constraints ===
select c.conrelid::regclass as table_name,c.conname,pg_get_constraintdef(c.oid) as definition from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' order by 1,2;
\echo === Noninternal triggers ===
select c.relname,t.tgname,pg_get_triggerdef(t.oid) as definition from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal order by 1,2;
\echo === Required core indexes (presence only, not performance) ===
select name, to_regclass('public.'||name) is not null as present from (values ('chat_sessions_a_status_idx'),('chat_sessions_b_status_idx'),('chat_messages_session_created_idx'),('chat_messages_expiry_idx'),('match_queue_waiting_idx'),('chat_messages_reply_idx'),('chat_reactions_session_idx')) as required(name);
\echo === Application RPC signatures (presence only, not authorization) ===
select signature,to_regprocedure('public.'||signature) is not null as present from (values ('start_fanger_match()'),('end_fanger_match(uuid)'),('leave_fanger_match_queue()'),('get_fanger_match_partner(uuid)'),('set_fanger_reaction(uuid,uuid,text)'),('submit_fanger_report(uuid,text,text)'),('send_fanger_message(uuid,uuid,text,uuid)'),('get_owner_club_goat_counts()')) as required(signature);

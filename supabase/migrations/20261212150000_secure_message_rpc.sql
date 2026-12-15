-- FANGER_SECURITY_REVIEW_STATUS: UNVERIFIED
-- Executable candidate; DO NOT APPLY before independent review and explicit
-- isolated staging authorization. Dependencies: initial schema and
-- 20261211120000_chat_interactions.sql (reply_to_message_id and trigger).
-- This migration does not implement matching uniqueness, safety exclusions,
-- retention scheduling, or durable client-side retries across page reloads.
begin;

alter table public.chat_messages add column if not exists client_message_id uuid;
create unique index if not exists chat_messages_sender_client_id_unique
  on public.chat_messages(sender_id, client_message_id) where client_message_id is not null;

-- IF NOT EXISTS alone does not validate a pre-existing index with this name.
do $$ begin
  if not exists (
    select 1 from pg_catalog.pg_index i
    where i.indexrelid=pg_catalog.to_regclass('public.chat_messages_sender_client_id_unique')
      and i.indrelid='public.chat_messages'::regclass and i.indisunique and i.indisvalid
      and i.indnkeyatts=2
      and pg_catalog.pg_get_indexdef(i.indexrelid,1,true)='sender_id'
      and pg_catalog.pg_get_indexdef(i.indexrelid,2,true)='client_message_id'
      and pg_catalog.pg_get_expr(i.indpred,i.indrelid)='(client_message_id IS NOT NULL)'
  ) then raise exception 'Existing message idempotency index is unsafe'; end if;
end $$;

create or replace function public.send_fanger_message(
  p_session_id uuid, p_client_message_id uuid, p_body text, p_reply_to uuid default null
) returns public.chat_messages
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_room public.chat_sessions%rowtype;
  v_message public.chat_messages%rowtype;
  v_now timestamptz;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_session_id is null or p_client_message_id is null or p_body is null
     or char_length(p_body) not between 1 and 2000 or p_body ~ '^[[:space:]]*$' then
    raise exception 'Invalid message' using errcode='22023';
  end if;

  -- Lock the authorized room so Skip/end/report and send serialize on the row.
  select * into v_room from public.chat_sessions s
    where s.id=p_session_id and v_user in (s.participant_a,s.participant_b)
    for update;
  if not found then raise exception 'Conversation not found' using errcode='42501'; end if;
  if v_room.status<>'active' or v_room.expires_at<=clock_timestamp() then
    raise exception 'Conversation is not active' using errcode='P0001';
  end if;

  -- Duplicate of an identical accepted request returns the original row; a key
  -- reused for a different room/body/reply fails. Ended rooms reject all calls.
  select * into v_message from public.chat_messages m
    where m.sender_id=v_user and m.client_message_id=p_client_message_id;
  if found then
    if v_message.session_id<>p_session_id or v_message.body<>p_body
       or v_message.reply_to_message_id is distinct from p_reply_to then
      raise exception 'Idempotency key already used' using errcode='23505';
    end if;
    return v_message;
  end if;
  if p_reply_to is not null and not exists (
    select 1 from public.chat_messages m where m.id=p_reply_to and m.session_id=p_session_id
  ) then raise exception 'Invalid reply target' using errcode='23514'; end if;

  v_now := clock_timestamp();
  insert into public.chat_messages(session_id,sender_id,body,reply_to_message_id,client_message_id,created_at,expires_at)
    values(p_session_id,v_user,p_body,p_reply_to,p_client_message_id,v_now,v_now+interval '24 hours')
    returning * into v_message;
  return v_message;
end $$;

revoke all on function public.send_fanger_message(uuid,uuid,text,uuid) from public, anon;
grant execute on function public.send_fanger_message(uuid,uuid,text,uuid) to authenticated;

-- CREATE OR REPLACE preserves prior ACLs; do not silently retain an unexpected
-- direct EXECUTE grantee from a conflicting pre-existing function.
do $$
declare f oid := 'public.send_fanger_message(uuid,uuid,text,uuid)'::regprocedure;
begin
  if pg_catalog.has_function_privilege('anon', f, 'EXECUTE') then
    raise exception 'Anonymous database role can execute secure send';
  end if;
  if exists (
    select 1 from pg_catalog.pg_proc p,
      lateral pg_catalog.aclexplode(coalesce(p.proacl, pg_catalog.acldefault('f',p.proowner))) a
    where p.oid=f and a.privilege_type='EXECUTE'
      and a.grantee <> p.proowner
      and a.grantee not in ('authenticated'::regrole::oid,'service_role'::regrole::oid)
  ) then raise exception 'Unexpected direct secure-send EXECUTE grantee'; end if;
end $$;

-- Never weaken RLS. Remove untrusted direct write paths on this table; inspect
-- all columns, including ones added by earlier migrations, not just a fixed list.
revoke insert, update, delete, truncate, references, trigger on public.chat_messages from public, anon, authenticated;
do $$
declare r text; col record; privilege_name text;
begin
  for col in select a.attname from pg_catalog.pg_attribute a
    where a.attrelid='public.chat_messages'::regclass and a.attnum>0 and not a.attisdropped loop
    execute format('revoke insert (%I), update (%I), references (%I) on public.chat_messages from public, anon, authenticated',col.attname,col.attname,col.attname);
  end loop;
  foreach r in array array['anon','authenticated'] loop
    foreach privilege_name in array array['DELETE','TRUNCATE','TRIGGER','REFERENCES'] loop
      if pg_catalog.has_table_privilege(r,'public.chat_messages',privilege_name) then
        raise exception 'Unsafe effective % on chat_messages for %',privilege_name,r;
      end if;
    end loop;
    for col in select a.attname from pg_catalog.pg_attribute a
      where a.attrelid='public.chat_messages'::regclass and a.attnum>0 and not a.attisdropped loop
      foreach privilege_name in array array['INSERT','UPDATE','REFERENCES'] loop
        if pg_catalog.has_column_privilege(r,'public.chat_messages',col.attname,privilege_name) then
          raise exception 'Unsafe effective % on chat_messages.% for %',privilege_name,col.attname,r;
        end if;
      end loop;
    end loop;
  end loop;
end $$;
commit;

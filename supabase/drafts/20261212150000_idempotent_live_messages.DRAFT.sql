-- NON-EXECUTABLE DRAFT; DO NOT APPLY without isolated review and approval.
begin;
do $$ begin raise exception 'UNREVIEWED DRAFT: do not execute'; end $$;
-- Local-only migration. Review and test in an isolated Supabase staging project
-- before any approved application. Depends on 20261211120000_chat_interactions.
-- This does not resolve queue races, safety exclusions or realtime authorization.

alter table public.chat_messages add column if not exists client_message_id uuid;
create unique index if not exists chat_messages_sender_client_id_unique
  on public.chat_messages(sender_id, client_message_id) where client_message_id is not null;

create or replace function public.send_fanger_message(
  p_session_id uuid, p_client_message_id uuid, p_body text, p_reply_to uuid default null
) returns public.chat_messages
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_room public.chat_sessions%rowtype;
  v_message public.chat_messages%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_session_id is null or p_client_message_id is null or p_body is null
     or char_length(p_body) not between 1 and 2000 or length(btrim(p_body))=0 then
    raise exception 'Invalid message' using errcode='22023';
  end if;
  select * into v_room from public.chat_sessions s where s.id=p_session_id
    and v_user in (s.participant_a,s.participant_b) for update;
  if not found then raise exception 'Conversation not found' using errcode='42501'; end if;

  -- A retry may return the already committed message even after the room ended;
  -- it must not insert again or reveal an unrelated user's data.
  select * into v_message from public.chat_messages m
    where m.sender_id=v_user and m.client_message_id=p_client_message_id;
  if found then
    if v_message.session_id<>p_session_id or v_message.body<>p_body
       or v_message.reply_to_message_id is distinct from p_reply_to then
      raise exception 'Idempotency key already used' using errcode='23505';
    end if;
    return v_message;
  end if;
  if v_room.status<>'active' or v_room.expires_at<=now() then
    raise exception 'Conversation is not active' using errcode='42501';
  end if;
  if p_reply_to is not null and not exists (
    select 1 from public.chat_messages m where m.id=p_reply_to and m.session_id=p_session_id
  ) then raise exception 'Invalid reply target' using errcode='23514'; end if;
  insert into public.chat_messages(session_id,sender_id,body,reply_to_message_id,client_message_id)
    values(p_session_id,v_user,p_body,p_reply_to,p_client_message_id)
    returning * into v_message;
  return v_message;
end $$;
revoke all on function public.send_fanger_message(uuid,uuid,text,uuid) from public, anon;
grant execute on function public.send_fanger_message(uuid,uuid,text,uuid) to authenticated;

-- Restrict the old direct-insert path so clients cannot bypass the server-owned
-- id/timestamps/idempotency logic. Effective inherited or future column grants
-- must be independently checked; reject this migration if they remain.
revoke insert on public.chat_messages from public, anon, authenticated;
revoke insert (id,session_id,sender_id,body,created_at,expires_at,reply_to_message_id,client_message_id)
  on public.chat_messages from public, anon, authenticated;
do $$
declare role_name text; col record;
begin
  foreach role_name in array array['anon','authenticated'] loop
    for col in select a.attname from pg_catalog.pg_attribute a
      where a.attrelid='public.chat_messages'::regclass and a.attnum>0 and not a.attisdropped loop
      if pg_catalog.has_column_privilege(role_name,'public.chat_messages',col.attname,'INSERT') then
        raise exception 'Unsafe inherited message INSERT for role % on column %',role_name,col.attname;
      end if;
    end loop;
  end loop;
end $$;

commit;

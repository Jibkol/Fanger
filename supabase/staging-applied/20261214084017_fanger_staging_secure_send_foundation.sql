-- Staging-only secure-send foundation adapted from the locally tested candidate.
alter table public.chat_messages add column reply_to_message_id uuid references public.chat_messages(id) on delete set null;
create index chat_messages_reply_idx on public.chat_messages(reply_to_message_id) where reply_to_message_id is not null;
alter table public.chat_messages add column client_message_id uuid;
create unique index chat_messages_sender_client_id_unique on public.chat_messages(sender_id,client_message_id) where client_message_id is not null;
create function public.send_fanger_message(p_session_id uuid,p_client_message_id uuid,p_body text,p_reply_to uuid default null) returns public.chat_messages
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_room public.chat_sessions%rowtype; v_message public.chat_messages%rowtype; v_now timestamptz;
begin
 if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_session_id is null or p_client_message_id is null or p_body is null or char_length(p_body) not between 1 and 2000 or p_body ~ '^[[:space:]]*$' then raise exception 'Invalid message' using errcode='22023'; end if;
 select * into v_room from public.chat_sessions s where s.id=p_session_id and v_user in (s.participant_a,s.participant_b) for update;
 if not found then raise exception 'Conversation not found' using errcode='42501'; end if;
 if v_room.status<>'active' or v_room.expires_at<=clock_timestamp() then raise exception 'Conversation is not active' using errcode='P0001'; end if;
 select * into v_message from public.chat_messages m where m.sender_id=v_user and m.client_message_id=p_client_message_id;
 if found then
  if v_message.session_id<>p_session_id or v_message.body<>p_body or v_message.reply_to_message_id is distinct from p_reply_to then raise exception 'Idempotency key already used' using errcode='23505'; end if;
  return v_message;
 end if;
 if p_reply_to is not null and not exists (select 1 from public.chat_messages m where m.id=p_reply_to and m.session_id=p_session_id) then raise exception 'Invalid reply target' using errcode='23514'; end if;
 v_now:=clock_timestamp();
 insert into public.chat_messages(session_id,sender_id,body,reply_to_message_id,client_message_id,created_at,expires_at) values(p_session_id,v_user,p_body,p_reply_to,p_client_message_id,v_now,v_now+interval '24 hours') returning * into v_message;
 return v_message;
end $$;
revoke all on function public.send_fanger_message(uuid,uuid,text,uuid) from public,anon;
grant execute on function public.send_fanger_message(uuid,uuid,text,uuid) to authenticated;

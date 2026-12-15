-- UNVERIFIED DRAFT; depends on reviewed chat continuity _refresh_fanger_chat and football community draft.
-- Abort before any changes. Isolated testing may strip this guard in memory only.
do $$ begin raise exception 'UNVERIFIED chat restore and group state migration'; end $$;
-- Lookup never creates, extends, reactivates or matches. The reviewed refresh helper
-- may expire an existing session according to the reconnect grace rules.
-- Explicitly ended/skipped sessions remain ended. The separate 30-minute consensual
-- recovery workflow remains a separate, unreviewed dependency.
create function public.fanger_lookup_active_chat(p_hint uuid default null)
returns table(result text,session_id uuid,expires_at timestamptz)
language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); n integer; s public.chat_sessions%rowtype; still_active boolean;
begin
 if u is null then raise exception 'unauthorized' using errcode='28000'; end if;
 if p_hint is not null then
  select cs.* into s from public.chat_sessions cs where cs.id=p_hint and u in (cs.participant_a,cs.participant_b);
  if not found then return query select 'unavailable'::text,null::uuid,null::timestamptz; return; end if;
  if s.status='active' and s.expires_at>clock_timestamp() then
   if to_regprocedure('public._refresh_fanger_chat(uuid)') is null then return query select 'unavailable'::text,null::uuid,null::timestamptz; return; end if;
   execute 'select public._refresh_fanger_chat($1)' into still_active using s.id;
   if still_active is true then return query select 'active'::text,s.id,s.expires_at; else return query select 'ended'::text,s.id,s.expires_at; end if;
  else return query select 'ended'::text,s.id,s.expires_at; end if;
  return;
 end if;
 select count(*) into n from public.chat_sessions cs where u in (cs.participant_a,cs.participant_b) and cs.status='active' and cs.expires_at>clock_timestamp();
 if n>1 then return query select 'ambiguous'::text,null::uuid,null::timestamptz; return; end if;
 if n=0 then return query select 'none'::text,null::uuid,null::timestamptz; return; end if;
 select cs.* into s from public.chat_sessions cs where u in (cs.participant_a,cs.participant_b) and cs.status='active' and cs.expires_at>clock_timestamp();
 if to_regprocedure('public._refresh_fanger_chat(uuid)') is null then return query select 'unavailable'::text,null::uuid,null::timestamptz; return; end if;
 execute 'select public._refresh_fanger_chat($1)' into still_active using s.id;
 if still_active is true then return query select 'active'::text,s.id,s.expires_at; else return query select 'ended'::text,s.id,s.expires_at; end if;
end $$;
revoke all on function public.fanger_lookup_active_chat(uuid) from public,anon,authenticated;
grant execute on function public.fanger_lookup_active_chat(uuid) to authenticated;

-- Read watermark and scroll anchor live on the private membership, not the public group.
alter table public.football_group_members add column last_read_at timestamptz;
alter table public.football_group_members add column last_read_message_id uuid;
alter table public.football_group_members add column scroll_message_id uuid;
alter table public.football_group_members add column scroll_offset integer check(scroll_offset between -50000 and 50000);
create function public.football_my_group_state()
returns table(group_id uuid,unread_count bigint,scroll_message_id uuid,scroll_offset integer)
language sql stable security definer set search_path=pg_catalog,public as $$
 select m.group_id,(select count(*) from public.football_group_messages msg where msg.group_id=m.group_id and msg.hidden_at is null and msg.sender_id<>auth.uid()
 and (msg.created_at,msg.id)>(coalesce(m.last_read_at,m.joined_at),coalesce(m.last_read_message_id,'00000000-0000-0000-0000-000000000000'::uuid))),m.scroll_message_id,m.scroll_offset
 from public.football_group_members m join public.football_groups g on g.id=m.group_id and g.disabled_at is null where auth.uid() is not null and m.user_id=auth.uid()
$$;
create function public.football_save_position(p_group uuid,p_message uuid,p_offset integer,p_mark_read boolean default false)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); msg public.football_group_messages%rowtype; member public.football_group_members%rowtype;
begin
 if u is null or p_message is null or p_offset is null or p_offset not between -50000 and 50000 or p_mark_read is null then raise exception 'invalid_request'; end if;
 select * into member from public.football_group_members m where m.group_id=p_group and m.user_id=u for update;
 if not found then raise exception 'not_member'; end if;
 select * into msg from public.football_group_messages m where m.group_id=p_group and m.id=p_message and m.hidden_at is null;
 if not found or not exists(select 1 from public.football_groups g where g.id=p_group and g.disabled_at is null) then raise exception 'unavailable'; end if;
 update public.football_group_members set scroll_message_id=msg.id,scroll_offset=p_offset,
 last_read_at=case when p_mark_read and (last_read_at is null or (msg.created_at,msg.id)>(last_read_at,coalesce(last_read_message_id,'00000000-0000-0000-0000-000000000000'::uuid))) then msg.created_at else last_read_at end,
 last_read_message_id=case when p_mark_read and (last_read_at is null or (msg.created_at,msg.id)>(last_read_at,coalesce(last_read_message_id,'00000000-0000-0000-0000-000000000000'::uuid))) then msg.id else last_read_message_id end
 where group_id=p_group and user_id=u;
end $$;
revoke all on function public.football_my_group_state(),public.football_save_position(uuid,uuid,integer,boolean) from public,anon,authenticated;
grant execute on function public.football_my_group_state(),public.football_save_position(uuid,uuid,integer,boolean) to authenticated;

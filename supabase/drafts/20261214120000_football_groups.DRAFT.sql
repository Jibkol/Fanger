-- DRAFT ONLY. FANGER_SECURITY_REVIEW_STATUS: UNVERIFIED.
-- NOT in migration chain. Never apply without independent review, backup and rollback verification.
-- Incomplete: no rate limits/moderation/reporting/fixture cache FK/realtime/retention.
create table public.football_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  kind text not null check (kind in ('general','fixture')),
  fixture_provider text,
  provider_fixture_id bigint,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  check ((kind='general' and fixture_provider is null and provider_fixture_id is null) or
         (kind='fixture' and fixture_provider is not null and provider_fixture_id is not null)),
  unique(fixture_provider,provider_fixture_id)
);
create table public.football_group_members (
  group_id uuid not null references public.football_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(group_id,user_id)
);
create table public.football_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.football_groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index football_group_messages_history_idx on public.football_group_messages(group_id,created_at,id);
alter table public.football_groups enable row level security;
alter table public.football_group_members enable row level security;
alter table public.football_group_messages enable row level security;
revoke all on public.football_groups,public.football_group_members,public.football_group_messages from public,anon,authenticated;
grant select on public.football_groups,public.football_group_members,public.football_group_messages to authenticated;
grant insert(group_id,user_id),delete on public.football_group_members to authenticated;
grant insert(group_id,sender_id,body) on public.football_group_messages to authenticated;
create policy group_discovery_public on public.football_groups for select to authenticated using(is_public);
create policy group_member_read_self on public.football_group_members for select to authenticated using(user_id=(select auth.uid()));
create policy group_member_join_public on public.football_group_members for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.football_groups g where g.id=group_id and g.is_public));
create policy group_member_leave_self on public.football_group_members for delete to authenticated using(user_id=(select auth.uid()));
create policy group_messages_member_read on public.football_group_messages for select to authenticated using(exists(select 1 from public.football_group_members m where m.group_id=football_group_messages.group_id and m.user_id=(select auth.uid())));
create policy group_messages_member_send on public.football_group_messages for insert to authenticated with check(sender_id=(select auth.uid()) and exists(select 1 from public.football_group_members m where m.group_id=football_group_messages.group_id and m.user_id=(select auth.uid())));
-- Requires review for membership-vs-leave races, inherited/default grants, role owner,
-- timestamp ordering and spoofing, auth session permanence, replay/idempotency, spam,
-- profanity/safety/report/ban workflow, Realtime RLS and private discovery semantics.

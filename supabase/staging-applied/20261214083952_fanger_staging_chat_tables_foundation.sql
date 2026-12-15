-- Staging foundation only. No anonymous authentication or chat RPC is enabled by this migration.
create table public.chat_sessions (
 id uuid primary key default gen_random_uuid(),
 participant_a uuid not null references auth.users(id) on delete cascade,
 participant_b uuid not null references auth.users(id) on delete cascade,
 status text not null default 'active' check (status in ('active','ended','expired','reported')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now() + interval '24 hours'),
 ended_at timestamptz,
 check (participant_a <> participant_b), check (expires_at > created_at)
);
create index chat_sessions_a_status_idx on public.chat_sessions(participant_a,status,expires_at);
create index chat_sessions_b_status_idx on public.chat_sessions(participant_b,status,expires_at);
create table public.chat_messages (
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null references public.chat_sessions(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(body) between 1 and 2000),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now() + interval '24 hours')
);
create index chat_messages_session_created_idx on public.chat_messages(session_id,created_at);
create index chat_messages_expiry_idx on public.chat_messages(expires_at);
create table public.match_queue (
 user_id uuid primary key references auth.users(id) on delete cascade,
 enqueued_at timestamptz not null default now(),
 last_attempt_at timestamptz not null default (now() - interval '3 seconds'),
 expires_at timestamptz not null default (now() + interval '3 minutes')
);
create index match_queue_waiting_idx on public.match_queue(expires_at,enqueued_at);
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.match_queue enable row level security;
revoke all on table public.chat_sessions,public.chat_messages,public.match_queue from public,anon,authenticated;
grant select on table public.chat_sessions,public.chat_messages to authenticated;
create policy sessions_read_participant on public.chat_sessions for select to authenticated using ((select auth.uid()) in (participant_a,participant_b));
create policy messages_read_participant on public.chat_messages for select to authenticated using (exists (select 1 from public.chat_sessions s where s.id=session_id and (select auth.uid()) in (s.participant_a,s.participant_b)));

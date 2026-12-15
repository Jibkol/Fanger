-- Rolled-back database-level flow test for FANGER staging (simulated JWT claims, NOT a browser test).
-- Run against the STAGING project only (osbybpdzrvgzxzfvubad). It raises at the end so nothing persists.
-- Result observed on 2026-12-14: all assertions behaved as expected (see docs/STAGING_RUNBOOK.md).
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
 out text := ''; r record; sid uuid; n int; mid uuid;
begin
 insert into auth.users(id, aud, role, is_anonymous) values (a,'authenticated','authenticated',true),(b,'authenticated','authenticated',true),(c,'authenticated','authenticated',true);
 insert into public.profiles(user_id,nickname,primary_club,favourite_player) values (a,'TestA','Arsenal','x'),(b,'TestB','Chelsea','x'),(c,'TestC','Spurs','x');
 perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
 select * into r from public.start_fanger_match(); out := out||'A join: '||r.result||E'\n'; reset role;
 perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
 select * into r from public.start_fanger_match(); out := out||'B join: '||r.result||E'\n'; sid := r.session_id; reset role;
 perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); set local role authenticated;
 select * into r from public.start_fanger_match(); out := out||'A re-poll same session: '||(r.session_id=sid)::text||E'\n';
 perform public.send_fanger_message(sid, gen_random_uuid(), 'hello from A', null); reset role;
 perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
 select count(*) into n from public.chat_messages where session_id=sid; out := out||'B sees msgs (expect 1): '||n||E'\n';
 select id into mid from public.chat_messages where session_id=sid limit 1;
 perform public.send_fanger_message(sid, gen_random_uuid(), 'reply from B', mid);
 out := out||'B reaction: '||public.set_fanger_reaction(sid, mid, '🔥')::text||E'\n'; reset role;
 perform set_config('request.jwt.claims', json_build_object('sub',c,'role','authenticated')::text, true); set local role authenticated;
 select count(*) into n from public.chat_messages where session_id=sid; out := out||'Outsider reads msgs (expect 0): '||n||E'\n';
 begin perform public.send_fanger_message(sid, gen_random_uuid(), 'x', null); out := out||'Outsider send: ALLOWED (BAD)'||E'\n'; exception when others then out := out||'Outsider send blocked'||E'\n'; end;
 begin insert into public.chat_messages(session_id,sender_id,body) values (sid,c,'x'); out := out||'Direct insert: ALLOWED (BAD)'||E'\n'; exception when others then out := out||'Direct insert blocked'||E'\n'; end; reset role;
 perform set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true); set local role authenticated;
 out := out||'Report: '||public.submit_fanger_report(sid,'spam','t')||' / again: '||public.submit_fanger_report(sid,'spam','t')||E'\n';
 begin perform public.send_fanger_message(sid, gen_random_uuid(), 'x', null); out := out||'Send after report: ALLOWED (BAD)'||E'\n'; exception when others then out := out||'Send after report blocked'||E'\n'; end; reset role;
 raise exception E'RESULTS (rolled back):\n%', out;
end $$;

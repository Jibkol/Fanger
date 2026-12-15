import test from 'node:test'; import assert from 'node:assert/strict'; import {readFile} from 'node:fs/promises';
const file='supabase/migrations/20261212150000_secure_message_rpc.sql';
const load=()=>readFile(file,'utf8');
test('candidate declares the expected four-parameter RPC and guarded readiness status',async()=>{
 const sql=await load();assert.match(sql,/FANGER_SECURITY_REVIEW_STATUS:\s*UNVERIFIED/);
 assert.match(sql,/function public\.send_fanger_message\(\s*p_session_id uuid,\s*p_client_message_id uuid,\s*p_body text,\s*p_reply_to uuid default null\s*\)/i);
 assert.match(sql,/security definer set search_path = ''/i);assert.match(sql,/auth\.uid\(\)/i);
});
test('candidate statically contains participant, lifecycle, validation, idempotency and direct-write controls',async()=>{
 const sql=await load();for(const pattern of [/v_user in \(s\.participant_a,s\.participant_b\)/i,/for update/i,/v_room\.status<>'active'/i,/char_length\(p_body\) not between 1 and 2000/i,/unique index[\s\S]*sender_id, client_message_id/i,/indisunique and i.indisvalid/i,/m\.session_id=p_session_id/i,/values\(p_session_id,v_user,p_body,p_reply_to,p_client_message_id,v_now/i,/revoke insert, update, delete, truncate, references, trigger/i,/has_column_privilege/i]) assert.match(sql,pattern);
});
test('candidate and client agree on RPC parameter names and no direct message INSERT',async()=>{
 const sql=await load();const client=await readFile('src/lib/chatService.js','utf8');
 for(const name of ['p_session_id','p_client_message_id','p_body','p_reply_to']) {assert.ok(sql.includes(name));assert.ok(client.includes(name));}
 assert.match(client,/\.rpc\('send_fanger_message'/);assert.doesNotMatch(client,/\.from\('chat_messages'\)\s*\.insert\(/);
});

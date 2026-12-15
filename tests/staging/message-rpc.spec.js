import {test,expect} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {randomUUID} from 'node:crypto';
// Real Auth, PostgREST and RPC behavior on isolated staging only. Requires the
// config's staging guard. Creates disposable-stage identities/data; no cleanup.
const url=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
async function participant(){
 const client=createClient(url,key,options), signup=await client.auth.signInAnonymously();
 expect(signup.error).toBeNull();const id=signup.data.user.id;
 const profile=await client.from('profiles').upsert({user_id:id,nickname:'Staging Fan',primary_club:'Chelsea',favourite_player:'Staging Test'});
 expect(profile.error).toBeNull();return {client,id};
}
test('staging secure-send authorization, idempotency and room lifecycle',async()=>{
 const [a,b,c]=await Promise.all([participant(),participant(),participant()]);
 // Two users find one another; retry only the queued caller. No mock endpoints.
 let ra=await a.client.rpc('start_fanger_match'),rb=await b.client.rpc('start_fanger_match');
 expect(ra.error).toBeNull();expect(rb.error).toBeNull();
 let first=Array.isArray(ra.data)?ra.data[0]:ra.data, second=Array.isArray(rb.data)?rb.data[0]:rb.data;
 if(first.result==='queued'){await new Promise(r=>setTimeout(r,2200));ra=await a.client.rpc('start_fanger_match');expect(ra.error).toBeNull();first=Array.isArray(ra.data)?ra.data[0]:ra.data;}
 if(second.result==='queued'){await new Promise(r=>setTimeout(r,2200));rb=await b.client.rpc('start_fanger_match');expect(rb.error).toBeNull();second=Array.isArray(rb.data)?rb.data[0]:rb.data;}
 expect(first.result).toBe('matched');expect(second.result).toBe('matched');expect(first.session_id).toBe(second.session_id);
 const room=first.session_id, id=randomUUID(), args={p_session_id:room,p_client_message_id:id,p_body:'staging rpc test',p_reply_to:null};
 // Parallel requests use distinct HTTP/DB sessions; prove one persisted row,
 // not merely two successful responses. This must run on approved staging only.
 const raceKey=randomUUID(), raceArgs={...args,p_client_message_id:raceKey,p_body:'concurrent staging rpc test'};
 const parallel=await Promise.all([a.client.rpc('send_fanger_message',raceArgs),a.client.rpc('send_fanger_message',raceArgs)]);
 expect(parallel.map(x=>x.error)).toEqual([null,null]);
 const raced=parallel.map(x=>Array.isArray(x.data)?x.data[0]:x.data);
 expect(raced[0].id).toBe(raced[1].id);
 const persistedRace=await a.client.from('chat_messages').select('id').eq('session_id',room).eq('client_message_id',raceKey);
 expect(persistedRace.error).toBeNull();expect(persistedRace.data).toHaveLength(1);
 const send=await a.client.rpc('send_fanger_message',args);expect(send.error).toBeNull();const row=Array.isArray(send.data)?send.data[0]:send.data;
 expect(row.sender_id).toBe(a.id);expect(row.session_id).toBe(room);expect(row.id).toBeTruthy();
 expect(Date.parse(row.expires_at)-Date.parse(row.created_at)).toBe(86400000);
 const retry=await a.client.rpc('send_fanger_message',args);expect(retry.error).toBeNull();expect((Array.isArray(retry.data)?retry.data[0]:retry.data).id).toBe(row.id);
 const mismatch=await a.client.rpc('send_fanger_message',{...args,p_body:'changed'});expect(mismatch.error).not.toBeNull();
 const outsider=await c.client.rpc('send_fanger_message',{...args,p_client_message_id:randomUUID()});expect(outsider.error).not.toBeNull();
 const forgedRoom=await a.client.rpc('send_fanger_message',{...args,p_session_id:randomUUID(),p_client_message_id:randomUUID()});expect(forgedRoom.error).not.toBeNull();
 const blank=await a.client.rpc('send_fanger_message',{...args,p_body:' ',p_client_message_id:randomUUID()});expect(blank.error).not.toBeNull();
 const oversized=await a.client.rpc('send_fanger_message',{...args,p_body:'x'.repeat(2001),p_client_message_id:randomUUID()});expect(oversized.error).not.toBeNull();
 // RPC has no sender or timestamp parameter; PostgREST must reject forged extras.
 const forgedParam=await a.client.rpc('send_fanger_message',{...args,p_sender_id:b.id});expect(forgedParam.error).not.toBeNull();
 const forgedTime=await a.client.rpc('send_fanger_message',{...args,p_created_at:'2000-01-01T00:00:00Z'});expect(forgedTime.error).not.toBeNull();
 const missing=await a.client.rpc('send_fanger_message',{...args,p_body:null});expect(missing.error).not.toBeNull();
 const forged=await a.client.from('chat_messages').insert({session_id:room,sender_id:b.id,body:'forged',created_at:'2000-01-01T00:00:00Z'});expect(forged.error).not.toBeNull();
 const hidden=await c.client.from('chat_messages').select('id').eq('session_id',room);expect(hidden.error).toBeNull();expect(hidden.data).toHaveLength(0);
 // A second genuine room lets us test reply-target cross-room injection.
 const d=await participant();
 let rc=await c.client.rpc('start_fanger_match'),rd=await d.client.rpc('start_fanger_match');
 expect(rc.error).toBeNull();expect(rd.error).toBeNull();
 let cr=Array.isArray(rc.data)?rc.data[0]:rc.data, dr=Array.isArray(rd.data)?rd.data[0]:rd.data;
 if(cr.result==='queued'){await new Promise(r=>setTimeout(r,2200));rc=await c.client.rpc('start_fanger_match');expect(rc.error).toBeNull();cr=Array.isArray(rc.data)?rc.data[0]:rc.data;}
 if(dr.result==='queued'){await new Promise(r=>setTimeout(r,2200));rd=await d.client.rpc('start_fanger_match');expect(rd.error).toBeNull();dr=Array.isArray(rd.data)?rd.data[0]:rd.data;}
 expect(cr.result).toBe('matched');expect(dr.result).toBe('matched');expect(cr.session_id).toBe(dr.session_id);expect(cr.session_id).not.toBe(room);
 const foreign=await c.client.rpc('send_fanger_message',{p_session_id:cr.session_id,p_client_message_id:randomUUID(),p_body:'other room',p_reply_to:null});expect(foreign.error).toBeNull();
 const foreignRow=Array.isArray(foreign.data)?foreign.data[0]:foreign.data;
 const badReply=await a.client.rpc('send_fanger_message',{...args,p_client_message_id:randomUUID(),p_reply_to:foreignRow.id});expect(badReply.error).not.toBeNull();
 // Skip calls end_fanger_match in the current schema; there is no skipped state.
 const ended=await a.client.rpc('end_fanger_match',{p_session_id:room});expect(ended.error).toBeNull();expect(ended.data).toBe(true);
 const after=await a.client.rpc('send_fanger_message',{...args,p_client_message_id:randomUUID()});expect(after.error).not.toBeNull();
});

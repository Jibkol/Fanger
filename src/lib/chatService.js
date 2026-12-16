import { supabase } from './supabase.js';
import { classifyMessageError, isValidMessageResult } from './messageErrors.js';
import { collectMessagePages } from './messagePagination.js';

const unavailable = reason => ({ ok: false, reason });

// Never matches or reactivates. The server may expire a session under its grace rules.
export async function lookupFangerChat(hint=null) {
  if (!supabase) return unavailable('not_configured');
  try {
    const {data,error}=await supabase.rpc('fanger_lookup_active_chat',{p_hint:hint});
    const row=Array.isArray(data)?data[0]:data;
    if(error||!row||!['active','ended','none','ambiguous','unavailable'].includes(row.result))return unavailable('recovery_unavailable');
    if(row.result==='active'&&(!row.session_id||!row.expires_at))return unavailable('invalid_response');
    return {ok:true,status:row.result,sessionId:row.session_id,expiresAt:row.expires_at};
  }catch{return unavailable('network_unavailable')}
}

export async function heartbeatFangerChat(sessionId) {
  if(!supabase||!sessionId)return unavailable('not_configured');
  try{const {data,error}=await supabase.rpc('heartbeat_fanger_chat',{p_session_id:sessionId});if(error)return unavailable('heartbeat_unavailable');return {ok:true,active:data===true}}catch{return unavailable('network_unavailable')}
}

export async function requestFangerMatch() {
  if (!supabase) return unavailable('not_configured');
  try {
    const { data, error } = await supabase.rpc('start_fanger_match');
    if (error) return unavailable(error.code === '28000' ? 'not_authenticated' : 'matching_unavailable');
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || !['matched', 'queued'].includes(row.result)) return unavailable('invalid_match_response');
    if (row.result === 'queued') return { ok: true, status: 'queued', sessionId: null, userId: null };
    if (!row.session_id) return unavailable('invalid_match_response');
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return unavailable('not_authenticated');
    return { ok: true, status: 'matched', sessionId: row.session_id, userId: user.id };
  } catch {
    return unavailable('network_unavailable');
  }
}

export async function endFangerMatch(sessionId) {
  if (!supabase || !sessionId) return unavailable('not_configured');
  try {
    const { data, error } = await supabase.rpc('end_fanger_match', { p_session_id: sessionId });
    if (error || data !== true) return unavailable('end_match_failed');
    return { ok: true };
  } catch {
    return unavailable('network_unavailable');
  }
}

export async function leaveFangerQueue() {
  if (!supabase) return unavailable('not_configured');
  try {
    const { error } = await supabase.rpc('leave_fanger_match_queue');
    return error ? unavailable('queue_cancel_failed') : { ok: true };
  } catch {
    return unavailable('network_unavailable');
  }
}

export async function getFangerMatchPartner(sessionId) {
  if (!supabase || !sessionId) return unavailable('not_configured');
  try {
    const { data, error } = await supabase.rpc('get_fanger_match_partner', { p_session_id: sessionId });
    if (error) return unavailable('participant_unavailable');
    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.nickname || !row?.primary_club) return unavailable('participant_unavailable');
    return { ok: true, participant: row };
  } catch {
    return unavailable('network_unavailable');
  }
}

export async function loadFangerMessages(sessionId) {
  if (!supabase || !sessionId) return unavailable('not_configured');
  try {
    // Keyset paging reduces offset shifts, but is not a database snapshot.
    return await collectMessagePages(({cursor,includeReply,pageSize})=>{
      let query = supabase.from('chat_messages').select(includeReply ? 'id,sender_id,body,created_at,reply_to_message_id' : 'id,sender_id,body,created_at')
        .eq('session_id', sessionId).order('created_at', { ascending: true }).order('id', { ascending: true }).limit(pageSize);
      if (cursor) query = query.or(cursor);
      return query;
    });
  } catch {
    return unavailable('network_unavailable');
  }
}

export async function sendFangerMessage(sessionId, body, replyToMessageId, clientMessageId) {
  if (!supabase || !sessionId) return unavailable('not_configured');
  if (!clientMessageId) return unavailable('secure_id_unavailable');
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return unavailable('not_authenticated');
    // This RPC is intentionally required: never silently fall back to an
    // unprotected direct INSERT when the migration is not deployed.
    const { data, error } = await supabase.rpc('send_fanger_message', {
      p_session_id: sessionId, p_client_message_id: clientMessageId,
      p_body: body, p_reply_to: replyToMessageId || null,
    });
    if (error) return unavailable(classifyMessageError(error));
    const row = Array.isArray(data) ? data[0] : data;
    if (!isValidMessageResult(row, sessionId, user.id)) return unavailable('send_unconfirmed');
    return { ok: true, message: row, userId: user.id };
  } catch {
    return unavailable('network_unavailable');
  }
}

export function subscribeToFangerMessages(sessionId, onMessage, onStatus) {
  if (!supabase || !sessionId) return null;
  const channel = supabase.channel(`fanger-chat-${sessionId}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `session_id=eq.${sessionId}`,
    }, payload => onMessage(payload.new))
    .subscribe(status => onStatus?.(status));
  return channel;
}

export async function getFangerSessionStatus(sessionId) {
  if (!supabase || !sessionId) return unavailable('not_configured');
  try {
    const { data, error } = await supabase.from('chat_sessions').select('status,expires_at')
      .eq('id', sessionId).maybeSingle();
    if (error || !data) return unavailable('session_unavailable');
    return { ok: true, status: data.status, expiresAt: data.expires_at };
  } catch {
    return unavailable('network_unavailable');
  }
}

export const FANGER_REACTIONS = ['⚽','💙','❤️','😂','🔥','👏','🐐','😭','🤝','🏆','💀','😍'];
export async function loadFangerReactions(sessionId) {
  if (!supabase || !sessionId) return unavailable('not_configured');
  try {
    const {data,error}=await supabase.from('chat_message_reactions').select('message_id,user_id,emoji').eq('session_id',sessionId);
    return error ? unavailable('reactions_unavailable') : {ok:true,reactions:data || []};
  } catch { return unavailable('network_unavailable'); }
}
export async function setFangerReaction(sessionId,messageId,emoji) {
  if (!supabase || !sessionId) return unavailable('not_configured');
  try {
    const {error}=await supabase.rpc('set_fanger_reaction',{p_session_id:sessionId,p_message_id:messageId,p_emoji:emoji});
    return error ? unavailable('reaction_failed') : {ok:true};
  } catch { return unavailable('network_unavailable'); }
}
export function subscribeToFangerReactions(sessionId,onChange,onStatus) {
  if (!supabase || !sessionId) return null;
  return supabase.channel(`fanger-reactions-${sessionId}`).on('postgres_changes',
    {event:'*',schema:'public',table:'chat_message_reactions',filter:`session_id=eq.${sessionId}`},onChange).subscribe(onStatus);
}
export async function submitFangerReport(sessionId,category,details) {
  if (!supabase || !sessionId) return unavailable('not_configured');
  try {
    const {data,error}=await supabase.rpc('submit_fanger_report',{p_session_id:sessionId,p_category:category,p_details:details});
    return error ? unavailable('report_failed') : {ok:true,status:data};
  } catch { return unavailable('network_unavailable'); }
}


export function openFangerTypingChannel(sessionId, onTyping) {
  if (!supabase || !sessionId) return null;
  try {
    const channel = supabase.channel(`typing:${sessionId}`, { config: { private: true, broadcast: { self: false } } });
    channel.on('broadcast', { event: 'typing' }, () => onTyping()).subscribe();
    let last = 0;
    return {
      notify() { const now = Date.now(); if (now - last < 2000) return; last = now; try { channel.send({ type: 'broadcast', event: 'typing', payload: {} }); } catch { /* ephemeral */ } },
      close() { try { supabase.removeChannel(channel); } catch { /* ignore */ } },
    };
  } catch { return null; }
}

export async function getFangerActiveCount() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('get_fanger_active_count');
    if (error || typeof data !== 'number') return null;
    return data;
  } catch { return null; }
}

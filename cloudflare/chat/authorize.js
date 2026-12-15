// Server-side admission primitive, not a complete chat service. Never put
// access tokens into query strings, logs, Durable Object names or responses.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function authorizeSession({authorization,sessionId,url,publishableKey,fetchImpl=fetch,now=Date.now()}) {
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization||'')||!UUID.test(sessionId||'')) return {ok:false,reason:'unauthorized'};
 if(url!=='https://osbybpdzrvgzxzfvubad.supabase.co'||!publishableKey) return {ok:false,reason:'not_configured'};
 const headers={authorization,apikey:publishableKey};
 try {
  const userResponse=await fetchImpl(`${url}/auth/v1/user`,{headers,signal:AbortSignal.timeout(5000)});
  if(!userResponse.ok)return {ok:false,reason:'unauthorized'};
  const user=await userResponse.json();if(!UUID.test(user?.id||''))return {ok:false,reason:'unauthorized'};
  const params=new URLSearchParams({id:`eq.${sessionId}`,select:'id,participant_a,participant_b,status,expires_at',limit:'1'});
  const response=await fetchImpl(`${url}/rest/v1/chat_sessions?${params}`,{headers,signal:AbortSignal.timeout(5000)});
  if(!response.ok)return {ok:false,reason:'unavailable'};
  const rows=await response.json();if(!Array.isArray(rows)||rows.length!==1)return {ok:false,reason:'unauthorized'};
  const room=rows[0],expiry=Date.parse(room.expires_at);
  if(room.id!==sessionId||![room.participant_a,room.participant_b].includes(user.id)||room.status!=='active'||!Number.isFinite(expiry)||expiry<=now)return {ok:false,reason:'unauthorized'};
  return {ok:true,userId:user.id,sessionId:room.id,expiresAt:room.expires_at};
 }catch{return {ok:false,reason:'unavailable'}}
}

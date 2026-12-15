// Staging-only HTTP gateway. This is not yet a WebSocket fan-out service.
// Never deploy until origin, authentication and live staging tests pass.
import {authorizeSession} from './authorize.js';
import {ChatRoom} from './room.js';
export {ChatRoom};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROJECT='https://osbybpdzrvgzxzfvubad.supabase.co';
export function createHandler(fetchImpl=fetch){return async function handle(request,env){
 const origin=request.headers.get('origin');
 const allowed=(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
 const cors=origin&&allowed.includes(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}:{};
 const response=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...cors}});
 if(origin&&!allowed.includes(origin))return response(403,{error:'origin_not_allowed'});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(request.method!=='POST')return response(405,{error:'method_not_allowed'});
 const path=new URL(request.url).pathname;if(path!=='/v1/messages')return response(404,{error:'not_found'});
 const length=request.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>8192))return response(413,{error:'too_large'});
 let data;try{const text=await request.text();if(new TextEncoder().encode(text).length>8192)return response(413,{error:'too_large'});data=JSON.parse(text)}catch{return response(400,{error:'invalid_request'})}
 if(!data||!UUID.test(data.sessionId||'')||!UUID.test(data.clientMessageId||'')||typeof data.body!=='string'||!data.body.trim()||[...data.body].length>2000||(data.replyTo!=null&&!UUID.test(data.replyTo)))return response(400,{error:'invalid_request'});
 const authorization=request.headers.get('authorization');const key=env.SUPABASE_PUBLISHABLE_KEY;
 const check=await authorizeSession({authorization,sessionId:data.sessionId,url:PROJECT,publishableKey:key,fetchImpl});
 if(!check.ok)return response(check.reason==='unauthorized'?403:503,{error:check.reason});
 try{
  const upstream=await fetchImpl(PROJECT+'/rest/v1/rpc/send_fanger_message',{method:'POST',headers:{authorization,apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_session_id:data.sessionId,p_client_message_id:data.clientMessageId,p_body:data.body,p_reply_to:data.replyTo??null}),signal:AbortSignal.timeout(8000)});
  if(!upstream.ok)return response(502,{error:'message_not_confirmed'});
  const payload=await upstream.json();
  const message=Array.isArray(payload)?(payload.length===1?payload[0]:null):payload;
  if(!message||message.session_id!==data.sessionId||message.sender_id!==check.userId||message.client_message_id!==data.clientMessageId)return response(502,{error:'message_not_confirmed'});
  return response(200,{message});
 }catch{return response(503,{error:'message_not_confirmed'})}
}}
export function createRouter(fetchImpl=fetch){return async function route(request,env){
 const url=new URL(request.url);
 if(url.pathname.startsWith('/v1/rooms/')){
  const sessionId=url.pathname.slice('/v1/rooms/'.length),origin=request.headers.get('origin');
  const allowed=(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!UUID.test(sessionId)||url.search||request.method!=='GET'||request.headers.get('upgrade')?.toLowerCase()!=='websocket')return new Response('Bad request',{status:400});
  if(!origin||!allowed.includes(origin))return new Response('Forbidden',{status:403});
  if(!env.CHAT_ROOMS)return new Response('Unavailable',{status:503});
  const id=env.CHAT_ROOMS.idFromName(sessionId);return env.CHAT_ROOMS.get(id).fetch(request);
 }
 return createHandler(fetchImpl)(request,env);
}}
export default {fetch(request,env){return createRouter()(request,env)}};

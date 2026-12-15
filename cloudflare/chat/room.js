// Staging prototype: authenticated fan-out for one-to-one conversations.
// Tokens are kept only in a live instance's memory; hibernation is not enabled.
// Restarts drop sockets and require clients to authenticate again.
import {authorizeSession} from './authorize.js';
import {createHandler} from './worker.js';
const PROJECT='https://osbybpdzrvgzxzfvubad.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BYTES=8192;
export class RoomProtocol {
 constructor({env,fetchImpl=fetch,now=()=>Date.now()}){this.env=env;this.fetchImpl=fetchImpl;this.now=now;this.clients=new Map();this.sessionId=null;this.expectedSessionId=null;}
 remove(socket){this.clients.delete(socket)}
 close(socket,code=1008,reason='Unauthorized'){this.remove(socket);try{socket.close(code,reason)}catch{}}
 reply(socket,obj){try{socket.send(JSON.stringify(obj));return true}catch{this.remove(socket);return false}}
 async check(client){return authorizeSession({authorization:client.authorization,sessionId:client.sessionId,url:PROJECT,publishableKey:this.env.SUPABASE_PUBLISHABLE_KEY,fetchImpl:this.fetchImpl,now:this.now()})}
 async message(socket,raw){
  if(typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX_BYTES){this.close(socket,1009,'Invalid message');return}
  let data;try{data=JSON.parse(raw)}catch{this.close(socket,1008,'Invalid message');return}
  if(!data||typeof data!=='object'||Array.isArray(data)){this.close(socket);return}
  let client=this.clients.get(socket);
  if(!client){
   if(data.type!=='authenticate'||(this.expectedSessionId&&data.sessionId!==this.expectedSessionId)||!UUID.test(data.sessionId||'')||typeof data.token!=='string'||data.token.length>4096||this.clients.size>=8){this.close(socket);return}
   client={sessionId:data.sessionId,authorization:`Bearer ${data.token}`,lastSend:0};
   const auth=await this.check(client);if(!auth.ok||this.sessionId&&this.sessionId!==data.sessionId){this.close(socket);return}
   this.sessionId=data.sessionId;client.userId=auth.userId;this.clients.set(socket,client);this.reply(socket,{type:'ready'});return;
  }
  if(data.type!=='send'||!UUID.test(data.clientMessageId||'')||typeof data.body!=='string'){this.reply(socket,{type:'error',error:'invalid_request'});return}
  const now=this.now();if(client.lastSend&&now-client.lastSend<500){this.reply(socket,{type:'error',error:'rate_limited',clientMessageId:data.clientMessageId});return}client.lastSend=now;
  const req=new Request('https://room.internal/v1/messages',{method:'POST',headers:{authorization:client.authorization,'content-type':'application/json'},body:JSON.stringify({sessionId:client.sessionId,clientMessageId:data.clientMessageId,body:data.body,replyTo:data.replyTo??null})});
  const result=await createHandler(this.fetchImpl)(req,this.env);
  if(!result.ok){this.reply(socket,{type:'error',error:'message_not_confirmed',clientMessageId:data.clientMessageId});return}
  const {message}=await result.json();
  // Every recipient is re-authorized; closed, expired or revoked conversations
  // do not receive the message. Failure to check never implies authorization.
  let failedRecipients=0;
  await Promise.all([...this.clients].map(async([target,recipient])=>{
   const auth=await this.check(recipient);
   if(!auth.ok){this.close(target);if(target!==socket)failedRecipients++;return}
   if(!this.reply(target,{type:'message',message})&&target!==socket)failedRecipients++;
  }));
  // This only reports failures among currently connected sockets. It does not
  // confirm that an absent/offline recipient received or read the message.
  if(failedRecipients&&this.clients.has(socket))this.reply(socket,{type:'warning',warning:'partial_delivery',clientMessageId:data.clientMessageId});
 }
}
// Cloudflare Durable Object using the standard (non-hibernating) WebSocket API.
// This is intentionally not exported from the deployed entrypoint yet.
export class ChatRoom {
 constructor(state,env){this.state=state;this.protocol=new RoomProtocol({env})}
 async fetch(request){
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('Upgrade required',{status:426});
  const target=new URL(request.url).pathname.slice('/v1/rooms/'.length);if(!UUID.test(target)||(this.protocol.expectedSessionId&&this.protocol.expectedSessionId!==target))return new Response('Bad request',{status:400});this.protocol.expectedSessionId=target;
  const pair=new WebSocketPair();const client=pair[0],server=pair[1];server.accept();
  const timeout=setTimeout(()=>{if(!this.protocol.clients.has(server))this.protocol.close(server,1008,'Authentication timeout')},5000);
  let pending=Promise.resolve(),queued=0;
  server.addEventListener('message',event=>{if(++queued>10){this.protocol.close(server,1008,'Rate limited');return}pending=pending.then(()=>this.protocol.message(server,event.data)).catch(()=>this.protocol.close(server,1011,'Service unavailable')).finally(()=>queued--)});
  server.addEventListener('close',()=>{clearTimeout(timeout);this.protocol.remove(server)});
  server.addEventListener('error',()=>{clearTimeout(timeout);this.protocol.remove(server)});
  return new Response(null,{status:101,webSocket:client});
 }
}

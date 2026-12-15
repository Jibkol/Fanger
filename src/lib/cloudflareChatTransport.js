// Experimental, opt-in client transport. Not wired to production chat.
// Auth is sent in the first frame, never placed in a URL.
export function createCloudflareChatTransport({url,sessionId,getToken,onMessage=()=>{},onStatus=()=>{},onReconnect=()=>{},WebSocketImpl=WebSocket,setTimer=setTimeout,clearTimer=clearTimeout}){
 let ws=null,closed=false,timer=null,attempt=0,generation=0;
 function status(s){onStatus(s)}
 async function connect(){
  const gen=++generation;if(closed)return;status('CONNECTING');
  let token;try{token=await getToken()}catch{token=null}
  if(closed||gen!==generation)return;
  if(!token){status('AUTH_ERROR');return}
  let parsed;try{parsed=new URL(url);if(parsed.protocol!=='wss:'||parsed.username||parsed.password||parsed.search||parsed.hash)throw Error();}catch{status('CONFIG_ERROR');return}
  try{ws=new WebSocketImpl(parsed.href)}catch{schedule(gen);return}
  const socket=ws;
  socket.onopen=()=>{if(closed||gen!==generation)return;socket.send(JSON.stringify({type:'authenticate',sessionId,token}));token=null};
  socket.onmessage=event=>{if(closed||gen!==generation)return;let data;try{data=JSON.parse(event.data)}catch{return}
   if(data?.type==='ready'){const wasReconnect=attempt>0;attempt=0;status('SUBSCRIBED');if(wasReconnect)onReconnect();return}
   if(data?.type==='message'&&data.message?.session_id===sessionId)onMessage(data.message);
   if(data?.type==='error')status('SEND_UNCONFIRMED');
  };
  socket.onerror=()=>{if(!closed&&gen===generation)status('CHANNEL_ERROR')};
  socket.onclose=()=>{if(closed||gen!==generation)return;status('CLOSED');schedule(gen)};
 }
 function schedule(gen){if(closed||gen!==generation)return;attempt++;timer=setTimer(()=>connect(),Math.min(30000,1000*2**Math.min(attempt-1,5)))}
 function close(){closed=true;generation++;if(timer!==null)clearTimer(timer);try{ws?.close()}catch{}ws=null;status('CLOSED')}
 return {connect,close};
}

// Portable request handlers. Secrets never enter responses or diagnostics.
const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(status,body,extra={})=>new Response(JSON.stringify(body),{status,headers:{...headers,...extra}});
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'GET, OPTIONS'};
async function authorized(header,secret){
 if(typeof secret!=='string'||secret.length<32||typeof header!=='string'||header.length>1024)return false;
 const enc=new TextEncoder(),a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(header))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('Bearer '+secret)));
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
export function makeSyncHandler({env,client,run}){return async request=>{
 if(request.method!=='POST')return json(405,{error:'method_not_allowed'});
 if(!await authorized(request.headers.get('authorization'),env.FIXTURE_SYNC_SECRET))return json(401,{error:'unauthorized'});
 if(env.FANGER_FIXTURES_ENABLED!=='true'||!env.HIGHLIGHTLY_API_KEY||!client)return json(503,{error:'sync_unavailable'});
 try{return json(200,await run({client,key:env.HIGHLIGHTLY_API_KEY}))}catch{return json(503,{error:'sync_unavailable'})}
}}
export function makeReadHandler({client,read,validate}){return async request=>{
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(request.method!=='GET')return json(405,{error:'method_not_allowed'},cors);
 const url=new URL(request.url),start=url.searchParams.get('start'),end=url.searchParams.get('end');
 if(!validate(start,end))return json(400,{error:'invalid_bounds'},cors);
 if(!client)return json(503,{error:'fixtures_unavailable'},cors);
 try{const result=await read(client,start,end);if(!result.ok)throw Error();return json(200,{fixtures:result.fixtures,updatedAt:result.updatedAt,stale:result.stale},cors)}catch{return json(503,{error:'fixtures_unavailable'},cors)}
}}

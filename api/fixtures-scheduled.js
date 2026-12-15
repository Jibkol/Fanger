// Deployment configuration is intentionally absent until security/recovery gates are met.
import {timingSafeEqual} from 'node:crypto';
import {createFixtureClient} from '../server/fixtures/runtime.js';
import {runScheduledSync} from '../server/fixtures/scheduled-run.js';
const authorized=(header,secret)=>{if(typeof secret!=='string'||secret.length<32||typeof header!=='string')return false;const a=Buffer.from(header),b=Buffer.from(`Bearer ${secret}`);return a.length===b.length&&timingSafeEqual(a,b)};
export function makeScheduledHandler({env=process.env,getClient=createFixtureClient,run=runScheduledSync}={}){return async(req,res)=>{
 res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');res.statusCode=405;return res.end(JSON.stringify({error:'method_not_allowed'}))}
 if(!authorized(req.headers?.authorization,env.CRON_SECRET)){res.statusCode=401;return res.end(JSON.stringify({error:'unauthorized'}))}
 const client=getClient();if(!client||!env.HIGHLIGHTLY_API_KEY){res.statusCode=503;return res.end(JSON.stringify({error:'sync_unavailable'}))}
 try{const result=await run({client,key:env.HIGHLIGHTLY_API_KEY});res.statusCode=200;return res.end(JSON.stringify(result))}catch{res.statusCode=503;return res.end(JSON.stringify({error:'sync_unavailable'}))}
}}
export default makeScheduledHandler();

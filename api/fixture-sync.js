// Server-to-server trigger only. No schedule is provisioned by this source file.
import {timingSafeEqual} from 'node:crypto';
import {createFixtureClient,synchronizeDate} from '../server/fixtures/runtime.js';
function matchesSecret(header,secret){if(!secret||typeof header!=='string')return false;const a=Buffer.from(header),b=Buffer.from(`Bearer ${secret}`);return a.length===b.length&&timingSafeEqual(a,b)}
export function makeSyncHandler({getClient=createFixtureClient,sync=synchronizeDate,env=process.env}={}){
 return async function(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
  if(req.method!=='POST'){res.setHeader('Allow','POST');res.statusCode=405;return res.end(JSON.stringify({error:'method_not_allowed'}))}
  if(!matchesSecret(req.headers?.authorization,env.FIXTURE_SYNC_SECRET)){res.statusCode=401;return res.end(JSON.stringify({error:'unauthorized'}))}
  const date=req.body?.date;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date){res.statusCode=400;return res.end(JSON.stringify({error:'invalid_date'}))}
  const client=getClient();if(!client||!env.HIGHLIGHTLY_API_KEY){res.statusCode=503;return res.end(JSON.stringify({error:'sync_unavailable'}))}
  try{const result=await sync({client,date,key:env.HIGHLIGHTLY_API_KEY});res.statusCode=200;return res.end(JSON.stringify(result))}catch{res.statusCode=503;return res.end(JSON.stringify({error:'sync_unavailable'}))}
 }
}
export default makeSyncHandler();

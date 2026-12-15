// Read shared snapshots only. Public requests never call Highlightly.
import {createFixtureClient,readSnapshot} from '../server/fixtures/runtime.js';
import {validateBounds} from '../server/fixtures/cache.js';
export function makeFixtureHandler({getClient=createFixtureClient,read=readSnapshot}={}){
 return async function handler(req,res){
  res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'){res.setHeader('Allow','GET');res.statusCode=405;return res.end(JSON.stringify({error:'method_not_allowed'}));}
  const client=getClient();if(!client){res.statusCode=503;return res.end(JSON.stringify({error:'fixtures_unavailable'}));}
  const query=req.query||Object.fromEntries(new URL(req.url,'http://local').searchParams);const {start,end}=query;
  if(!validateBounds(start,end)){res.statusCode=400;return res.end(JSON.stringify({error:'invalid_bounds'}));}
  try{const result=await read(client,start,end);if(!result.ok)throw Error('unavailable');res.statusCode=200;return res.end(JSON.stringify({fixtures:result.fixtures,updatedAt:result.updatedAt,stale:result.stale}));}
  catch{res.statusCode=503;return res.end(JSON.stringify({error:'fixtures_unavailable'}));}
 }
}
export default makeFixtureHandler();

// Orchestration only. No public endpoint or scheduler calls this draft module.
// store.commit must atomically upsert every fixture + mark coverage for the exact date,
// enforce a generation/fencing token and never delete rows absent from provider output.
// Persistent implementation, distributed lock and transaction are NOT yet provided.
import {normalizeFixture,ProviderError} from './provider.js';

export async function syncFixtureDate({date,clubMappings,fetchPage,store,sleep=ms=>new Promise(r=>setTimeout(r,ms)),random=Math.random,maxAttempts=3,maxPages=25}) {
 if(!Array.isArray(clubMappings)||!clubMappings.length)throw new ProviderError('mappings_missing');
 const ids=new Set();for(const club of clubMappings){if(!club.enabled)continue;if(!club.verifiedSeniorMens||!Number.isSafeInteger(club.providerId)||club.providerId<=0)throw new ProviderError('mapping_unverified');ids.add(club.providerId)}
 if(!ids.size)throw new ProviderError('mappings_missing');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw new ProviderError('invalid_date');
 const rows=[];let total=1;
 for(let page=1;page<=total;page++){
  let data;
  for(let attempt=0;attempt<maxAttempts;attempt++){
   try{data=await fetchPage({date,page});break}catch(e){
    // Never retry quota/auth/invalid or unknown errors; provider reset timing may be long.
    if(e?.code!=='unavailable'||attempt===maxAttempts-1)throw e;
    await sleep(Math.floor(250*2**attempt*(0.75+random()*0.5)));
   }
  }
  if(!Array.isArray(data?.rows)||!Number.isInteger(data.totalPages)||data.totalPages<1||data.totalPages>maxPages||(page>1&&data.totalPages!==total))throw new ProviderError('invalid_pagination');
  total=data.totalPages;rows.push(...data.rows);
 }
 const unique=new Map();
 for(const row of rows){
  const h=row?.homeTeam?.id,a=row?.awayTeam?.id;
  if(!ids.has(h)&&!ids.has(a))continue;
  const fixture=normalizeFixture(row);
  // A malformed relevant fixture invalidates coverage, not just the row: never show a false empty day.
  if(!fixture||!fixture.kickoff)throw new ProviderError('invalid_fixture');
  unique.set(fixture.id,fixture);
 }
 const fixtures=[...unique.values()];
 // Must be transactional: upserts + coverage together, only after all pages succeed.
 await store.commit({date,fixtures});
 return {date,count:fixtures.length};
}

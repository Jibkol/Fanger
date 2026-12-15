// Server-only shared-cache runtime. Nothing here contains or returns provider credentials.
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {matchesForDate,selectTracked,normalizeFixture,ProviderError} from './provider.js';
import {snapshotResult,utcDays,validateBounds} from './cache.js';

export function createFixtureClient(env=process.env){
 if(env.FANGER_FIXTURES_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)return null;
 return createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
}
async function checked(query){const {data,error}=await query;if(error)throw new Error('store_unavailable');return data}
export async function readSnapshot(client,start,end,now=Date.now()){
 if(!client||!validateBounds(start,end))return {ok:false,reason:'unavailable'};
 const dates=utcDays(start,end);
 const coverage=await checked(client.from('fixture_cache_coverage').select('utc_date,completed_at,mapping_version').in('utc_date',dates));
 const {data:fixtures,error,count}=await client.from('fixture_cache').select('payload',{count:'exact'}).gte('kickoff_at',start).lt('kickoff_at',end).limit(5000);
 if(error||!Array.isArray(fixtures)||!Number.isSafeInteger(count)||count!==fixtures.length)throw new Error('incomplete_snapshot');
 return snapshotResult({fixtures,coverage,start,end,now});
}
export async function synchronizeDate({client,date,fetchMatches=matchesForDate,key, sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 if(!client)throw new Error('not_configured');
 const clubs=await checked(client.from('fixture_tracked_clubs').select('provider_team_id,display_name,verified_senior_mens,enabled').eq('enabled',true).order('provider_team_id'));
 // The product requires all 24 clubs; do not certify a partial snapshot as complete.
 if(clubs.length!==24||clubs.some(c=>!c.verified_senior_mens||!Number.isSafeInteger(c.provider_team_id)||c.provider_team_id<=0)||new Set(clubs.map(c=>c.provider_team_id)).size!==24)throw new Error('mapping_unverified');
 const mapping=createHash('sha256').update(JSON.stringify(clubs.map(c=>[c.provider_team_id,c.display_name]))).digest('hex');
 const run=await checked(client.rpc('fixture_start_sync',{p_date:date}));if(!run)throw new Error('sync_busy');
 try{
  const reserve=async()=>await checked(client.rpc('fixture_reserve_request'))===true;
  let result;for(let attempt=0;attempt<3;attempt++){
   try{result=await fetchMatches({date,key,reserve});break}catch(e){if(e?.code!=='unavailable'||attempt===2)throw e;await sleep(250*2**attempt)}
  }
  const fixtures=selectTracked(result.rows,clubs.map(c=>c.provider_team_id));
  // Fail coverage for malformed relevant records; never silently drop one.
  const relevant=result.rows.filter(r=>clubs.some(c=>c.provider_team_id===r?.homeTeam?.id||c.provider_team_id===r?.awayTeam?.id));
  if(relevant.some(r=>{const f=normalizeFixture(r);return !f||!f.kickoff||f.kickoff.slice(0,10)!==date})||fixtures.length!==new Set(relevant.map(r=>r?.id)).size)throw new ProviderError('invalid_fixture');
  const count=await checked(client.rpc('fixture_finish_sync',{p_run:run,p_rows:fixtures,p_mapping:mapping}));
  return {date,count};
 }catch(e){try{await checked(client.rpc('fixture_fail_sync',{p_run:run,p_code:typeof e?.code==='string'?e.code:'sync_failed'}))}catch{}throw e}
}

// Highlightly Football API adapter. Server only; do not import into browser bundles.
const STATUS=Object.freeze({'Not started':'scheduled','To be announced':'scheduled','First half':'live','Second half':'live','In progress':'live','Half time':'half_time','Extra time':'extra_time','Break time':'extra_time','Penalties':'penalties','Finished':'full_time','Finished after penalties':'full_time','Finished after extra time':'full_time','Postponed':'postponed','Suspended':'suspended','Interrupted':'suspended','Cancelled':'cancelled','Abandoned':'abandoned','Awarded':'awarded','Unknown':'unknown'});
export function statusOf(code){return STATUS[code]||'unknown'}
const safeText=v=>typeof v==='string'&&v.trim()?v.trim().slice(0,160):null;
const safeLogo=v=>{try{if(typeof v!=='string'||v.length>2048)return null;const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}};
export function normalizeFixture(row){
 const home=row?.homeTeam,away=row?.awayTeam;if(!Number.isSafeInteger(row?.id)||!Number.isSafeInteger(home?.id)||!Number.isSafeInteger(away?.id))return null;
 const kickoff=typeof row.date==='string'&&/(?:Z|[+-]\d\d:\d\d)$/i.test(row.date)&&Number.isFinite(Date.parse(row.date))?new Date(row.date).toISOString():null;
 const status=statusOf(row?.state?.description);const match=typeof row?.state?.score?.current==='string'?/^\s*(\d{1,3})\s*-\s*(\d{1,3})\s*$/.exec(row.state.score.current):null;
 // Do not infer a score for a match that has not started.
 const score=match&&!['scheduled','unknown'].includes(status)?{home:Number(match[1]),away:Number(match[2])}:{home:null,away:null};
 return {id:row.id,kickoff,status,providerStatus:safeText(row?.state?.description),home:{id:home.id,name:safeText(home.name),logo:safeLogo(home.logo)},away:{id:away.id,name:safeText(away.name),logo:safeLogo(away.logo)},competition:{id:Number.isSafeInteger(row?.league?.id)?row.league.id:null,name:safeText(row?.league?.name),logo:safeLogo(row?.league?.logo)},score,venue:safeText(row?.venue?.name)};
}
export function selectTracked(rows,ids){const allowed=new Set(ids.filter(Number.isSafeInteger)),unique=new Map();for(const row of rows){const f=normalizeFixture(row);if(f&&(allowed.has(f.home.id)||allowed.has(f.away.id)))unique.set(f.id,f)}return [...unique.values()].sort((a,b)=>(a.kickoff||'9999').localeCompare(b.kickoff||'9999')||a.id-b.id)}
export class ProviderError extends Error{constructor(code){super(code);this.code=code}}
const ENDPOINTS=new Set(['matches','teams','leagues']);
// No public route calls this adapter. Each page is one provider request.
export async function fetchHighlightlyPage({endpoint,params={},key,fetchImpl=fetch,timeoutMs=8000}){
 if(!key)throw new ProviderError('not_configured');if(!ENDPOINTS.has(endpoint))throw new ProviderError('invalid_endpoint');
 const query=new URLSearchParams();for(const [k,v] of Object.entries(params))if(v!==undefined&&v!==null)query.set(k,String(v));
 let response;try{response=await fetchImpl(`https://soccer.highlightly.net/${endpoint}?${query}`,{headers:{'x-rapidapi-key':key},signal:AbortSignal.timeout(timeoutMs)})}catch{throw new ProviderError('unavailable')}
 if(response.status===429)throw new ProviderError('quota');if(response.status===401||response.status===403)throw new ProviderError('authentication');if(!response.ok)throw new ProviderError('unavailable');
 // Cap provider payloads before parsing; a hostile or broken upstream must not
 // exhaust the Edge runtime. Do not log body content or headers.
 let data;try{
  const maxBytes=2*1024*1024,declared=response.headers.get('content-length');
  if(declared&&/^\d+$/.test(declared)&&Number(declared)>maxBytes)throw Error('too_large');
  if(!response.body)throw Error('empty_body');
  const reader=response.body.getReader();let total=0,chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();throw Error('too_large')}chunks.push(value)}}finally{reader.releaseLock()}
  const bytes=new Uint8Array(total);let pos=0;for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.byteLength}
  data=JSON.parse(new TextDecoder().decode(bytes));
 }catch{throw new ProviderError('provider_error')}
 const p=data?.pagination;if(!Array.isArray(data?.data)||!p||!Number.isSafeInteger(p.totalCount)||!Number.isSafeInteger(p.offset)||!Number.isSafeInteger(p.limit)||p.offset<0||p.totalCount<0||p.limit<=0||data.data.length>p.limit)throw new ProviderError('invalid_pagination');
 const header=n=>{const v=response.headers?.get?.(n);return v!==null&&v!==undefined&&/^\d+$/.test(v)?Number(v):null};
 return {rows:data.data,total:p.totalCount,offset:p.offset,limit:p.limit,plan:safeText(data?.plan?.tier),quota:{limit:header('x-ratelimit-requests-limit'),remaining:header('x-ratelimit-requests-remaining')}};
}
export async function fetchProviderFixtures({date,key,fetchImpl,timeoutMs}){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw new ProviderError('invalid_date');const p=await fetchHighlightlyPage({endpoint:'matches',params:{date,timezone:'Etc/UTC',limit:100,offset:0},key,fetchImpl,timeoutMs});if(p.total>p.rows.length)throw new ProviderError('pagination_required');return p.rows}
export async function fetchAllPages({endpoint,params={},key,fetchImpl,timeoutMs,limit=100,maxPages=10,reserve}){
 if(typeof reserve!=='function')throw new ProviderError('budget_guard_required');
 if(!Number.isSafeInteger(limit)||limit<=0||!Number.isSafeInteger(maxPages)||maxPages<=0)throw new ProviderError('invalid_pagination');
 let rows=[],expected=null;
 for(let page=0;page<maxPages;page++){
  if(!await reserve())throw new ProviderError('quota');
  const offset=page*limit;
  const p=await fetchHighlightlyPage({endpoint,params:{...params,limit,offset},key,fetchImpl,timeoutMs});
  if(p.offset!==offset||p.limit!==limit||(expected!==null&&p.total!==expected)||p.rows.length!==Math.min(limit,Math.max(0,p.total-offset)))throw new ProviderError('invalid_pagination');
  expected=p.total;rows.push(...p.rows);
  if(rows.length===p.total)return {rows,plan:p.plan,quota:p.quota};
 }
 throw new ProviderError('pagination_limit');
}
// Discovery uses documented /teams and /leagues. IDs must still be reviewed to distinguish
// men's first teams from similarly named women's, reserve and youth sides.
export async function discoverTeams({name,...options}){if(typeof name!=='string'||name.trim().length<2)throw new ProviderError('invalid_query');return fetchAllPages({endpoint:'teams',params:{name:name.trim(),type:'club'},...options})}
export async function discoverLeagues({name,countryName,...options}){if(typeof name!=='string'||!name.trim())throw new ProviderError('invalid_query');return fetchAllPages({endpoint:'leagues',params:{leagueName:name.trim(),countryName},...options})}
export async function matchesForDate({date,...options}){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw new ProviderError('invalid_date');return fetchAllPages({endpoint:'matches',params:{date,timezone:'Etc/UTC'},...options})}

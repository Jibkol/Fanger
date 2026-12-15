// One bounded scheduled task per invocation. No provider calls without DB reservation.
import {synchronizeDate} from './runtime.js';
const DAY=86400000;
export function scheduledDates(now=Date.now()){
 if(!Number.isFinite(now))throw Error('invalid_time');
 const utc=new Date(now);utc.setUTCHours(0,0,0,0);
 // Include the prior UTC date for time zones whose local day begins before UTC midnight.
 return Array.from({length:17},(_,i)=>new Date(utc.getTime()+(i-1)*DAY).toISOString().slice(0,10));
}
export function selectSyncDate(dates,coverage,now=Date.now(),maxAge=12*3600000){
 if(!Array.isArray(dates)||!Array.isArray(coverage)||!Number.isFinite(now)||!Number.isFinite(maxAge)||maxAge<=0)throw Error('invalid_schedule');
 const rows=new Map(coverage.map(c=>[c.utc_date,c]));
 // Refresh oldest or missing day first. Missing coverage always takes priority.
 const missing=dates.find(date=>!rows.has(date));if(missing)return missing;
 const candidates=dates.map(date=>({date,time:Date.parse(rows.get(date)?.completed_at)})).filter(x=>!Number.isFinite(x.time)||x.time>now||now-x.time>=maxAge);
 candidates.sort((a,b)=>(Number.isFinite(a.time)?a.time:0)-(Number.isFinite(b.time)?b.time:0));
 return candidates[0]?.date||null;
}
export async function runScheduledSync({client,key,now=Date.now(),sync=synchronizeDate}){
 if(!client||!key)throw Error('not_configured');
 const dates=scheduledDates(now);
 const {data,error}=await client.from('fixture_cache_coverage').select('utc_date,completed_at').in('utc_date',dates);
 if(error||!Array.isArray(data))throw Error('store_unavailable');
 const date=selectSyncDate(dates,data,now);if(!date)return {status:'up_to_date'};
 const result=await sync({client,key,date});return {status:'success',date:result.date,count:result.count};
}

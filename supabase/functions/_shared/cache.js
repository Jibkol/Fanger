// Public responses must only use verified shared snapshots. No provider requests here.
export function validateBounds(start,end){
 if(typeof start!=='string'||typeof end!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(start)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(end))return false;
 let a=Date.parse(start),b=Date.parse(end);return Number.isFinite(a)&&Number.isFinite(b)&&new Date(a).toISOString()===start&&new Date(b).toISOString()===end&&b>a&&b-a<=27*3600000;
}
export function utcDays(start,end){let d=new Date(start);d.setUTCHours(0,0,0,0);let days=[];while(d.getTime()<Date.parse(end)){days.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+1)}return days;}
export function snapshotResult({fixtures,coverage,start,end,now=Date.now(),maxAgeMs=6*3600000}){
 if(!validateBounds(start,end)||!Array.isArray(fixtures)||!Array.isArray(coverage))return {ok:false,reason:'unavailable'};
 const days=utcDays(start,end);const matched=days.map(date=>coverage.find(c=>c.utc_date===date));
 if(matched.some(c=>!c||!Number.isFinite(Date.parse(c.completed_at))||!c.mapping_version))return {ok:false,reason:'unavailable'};
 // Snapshots must have been created for the same mapping version; otherwise no reliable empty state.
 if(new Set(matched.map(c=>c.mapping_version)).size!==1)return {ok:false,reason:'unavailable'};
 let oldest=Math.min(...matched.map(c=>Date.parse(c.completed_at)));
 if(oldest>now+60000)return {ok:false,reason:'unavailable'};
 const seen=new Set();let selected=[];
 for(const row of fixtures){const f=row?.payload;const t=Date.parse(f?.kickoff);if(!Number.isSafeInteger(f?.id)||!Number.isFinite(t)||t<Date.parse(start)||t>=Date.parse(end)||seen.has(f.id))continue;seen.add(f.id);selected.push(f)}
 selected.sort((a,b)=>a.kickoff.localeCompare(b.kickoff)||a.id-b.id);
 return {ok:true,fixtures:selected,updatedAt:new Date(oldest).toISOString(),stale:now-oldest>maxAgeMs};
}

// Nigeria uses West Africa Time (UTC+1) year-round.
export const nigeriaDate=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
export function shiftDate(date,days){const d=new Date(date+'T12:00:00Z');if(!Number.isFinite(d.getTime()))throw Error('invalid_date');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export function nigeriaBounds(date){if(!/^\d{4}-\d\d-\d\d$/.test(date))throw Error('invalid_date');const start=Date.parse(date+'T00:00:00Z')-3600000;if(!Number.isFinite(start)||new Date(start+3600000).toISOString().slice(0,10)!==date)throw Error('invalid_date');return {start:new Date(start).toISOString(),end:new Date(start+86400000).toISOString()}}
export const nigeriaTime=iso=>new Date(iso).toLocaleTimeString('en-GB',{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit'});

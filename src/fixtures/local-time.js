// Calendar boundaries follow the browser's local time zone, including DST changes.
export function localDate(d=new Date()){
 const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');
 return `${y}-${m}-${day}`;
}
export function localBounds(date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('invalid_date');
 const [y,m,d]=date.split('-').map(Number),start=new Date(y,m-1,d,0,0,0,0);
 if(localDate(start)!==date)throw Error('invalid_date');
 const end=new Date(y,m-1,d+1,0,0,0,0);
 return {start:start.toISOString(),end:end.toISOString()};
}
export const localTime=iso=>new Date(iso).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});

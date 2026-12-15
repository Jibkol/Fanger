// A civil day is not always 24 hours: derive both boundaries in the user's local timezone.
export function localDayBounds(date) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
 const [year,month,day]=date.split('-').map(Number);
 const start=new Date(year,month-1,day);
 if(start.getFullYear()!==year||start.getMonth()!==month-1||start.getDate()!==day)return null;
 const end=new Date(year,month-1,day+1);
 return {start:start.toISOString(),end:end.toISOString()};
}

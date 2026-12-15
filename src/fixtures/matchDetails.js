// Render only details explicitly present in the fixture data. Missing or malformed
// provider fields produce an unavailable state, never synthetic match events.
function text(value) { return typeof value==='string' ? value.trim() : ''; }
export function matchDetails(fixture) {
 const stats=Array.isArray(fixture?.statistics)?fixture.statistics.flatMap(item=>{
  const label=text(item?.label);const value=typeof item?.value==='number'&&Number.isFinite(item.value)?String(item.value):text(item?.value);
  return label&&value?[{label,value}]:[];
 }):[];
 const events=Array.isArray(fixture?.events)?fixture.events.flatMap(item=>{
  const description=typeof item==='string'?text(item):text(item?.description);
  const minute=typeof item?.minute==='number'&&Number.isFinite(item.minute)?`${item.minute}′`:text(item?.minute);
  return description?[{description,minute}]:[];
 }):[];
 const lineups=Array.isArray(fixture?.lineups)?fixture.lineups.flatMap(item=>{
  const name=typeof item==='string'?text(item):text(item?.name);
  return name?[name]:[];
 }):[];
 return {stats,events,lineups};
}

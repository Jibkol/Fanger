// Suggest provider club IDs without certifying them. Provider teams can include
// women, youth, reserve and similarly named sides; ambiguous results fail closed.
const disallowed = /\b(?:women|woman|ladies|female|girls|youth|reserves?|academy|under\s*\d{1,2}|u\s*\d{1,2})\b/i;
const clean = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function suggestClubMapping(name, teams) {
 const wanted=clean(name);
 if(!wanted || !Array.isArray(teams)) return {status:'invalid',candidate:null};
 const matches=teams.filter(team => Number.isSafeInteger(team?.id) && team.id>0 && team.type==='club' && !disallowed.test(clean(team.name)) && clean(team.name)===wanted);
 if(matches.length===0) return {status:'not_found',candidate:null};
 if(matches.length!==1) return {status:'ambiguous',candidate:null};
 return {status:'needs_verification',candidate:{provider_team_id:matches[0].id,display_name:name,verified_senior_mens:false,enabled:false}};
}

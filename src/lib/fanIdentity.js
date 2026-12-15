// Explicitly supplied country identity only. This is a seed, not a comprehensive world dataset.
export const DEMONYMS = Object.freeze({
  'Nigeria':['Nigerian'], 'United Kingdom':['British'], 'England':['English'], 'Sweden':['Swedish'],
  'Mexico':['Mexican'], 'Argentina':['Argentinian','Argentine'], 'Brazil':['Brazilian'],
  'Germany':['German'], 'Italy':['Italian'], 'Spain':['Spanish'], 'France':['French'],
  'Portugal':['Portuguese'], 'Netherlands':['Dutch'], 'Japan':['Japanese'],
  'United States':['American'], 'Canada':['Canadian'],
});
// Source-supported seed only; neutral club name is used for all other clubs.
export const SUPPORTER_IDENTITIES = Object.freeze({
  'Barcelona':{officialName:'FC Barcelona',preferred:'Culer',alternatives:[],context:'Catalan',source:'https://www.fcbarcelona.com/en/news/1117030/soc-culer-an-initiative-to-celebrate-the-clubs-115th-anniversary',verified:true},
  'FC Barcelona':{officialName:'FC Barcelona',preferred:'Culer',alternatives:[],context:'Catalan',source:'https://www.fcbarcelona.com/en/news/1117030/soc-culer-an-initiative-to-celebrate-the-clubs-115th-anniversary',verified:true},
  'Real Madrid':{officialName:'Real Madrid CF',preferred:'Madridista',alternatives:[],context:'Spanish',source:'https://www.realmadrid.com/en-US/the-club/fan-clubs/bielorrusia--uros-blancos',verified:true},
  'Arsenal':{officialName:'Arsenal Football Club',preferred:'Gunner',alternatives:['Gooner'],context:'English',source:'https://www.arsenal.com/feature/why-are-arsenal-fans-called-gooners-aQBVA3R04jwH',verified:true},
  'Chelsea':{officialName:'Chelsea Football Club',preferred:'Blue',alternatives:[],context:'English',source:'https://www.chelseafc.com/en/news/article/120-generational-support-the-niditch-family',verified:true},
  'Inter Milan':{officialName:'FC Internazionale Milano',preferred:'Nerazzurro',alternatives:['Interista'],context:'Italian',source:'https://www.inter.it/en/news/interista-loyalty-program-inter',verified:true},
});
export function formatFanIdentity(country,club) {
  const demonym=DEMONYMS[country]?.[0];
  const supporter=SUPPORTER_IDENTITIES[club]?.preferred || (club ? `${club} supporter` : 'Fan');
  return demonym ? `${demonym} ${supporter}` : supporter;
}
// Use only the verified seed; never invent an unfamiliar club's supporter name.
export function clubSupporterName(club){return SUPPORTER_IDENTITIES[club]?.preferred || (club ? `${club} supporter` : 'Fan');}
export function countryDisplay(code){
 if(typeof code!=='string'||!/^[A-Z]{2}$/.test(code)||['XX','ZZ'].includes(code))return null;
 try {const name=new Intl.DisplayNames(undefined,{type:'region'}).of(code);if(!name||name===code)return null;return {name,flag:String.fromCodePoint(...[...code].map(c=>0x1F1E6+c.charCodeAt(0)-65))}}catch{return null}
}

// Country-name → citizen form. Primary lookup for names; codes use DEMONYMS_BY_CODE below.
export const DEMONYMS = Object.freeze({
  'Nigeria':['Nigerian'], 'United Kingdom':['British'], 'England':['English'], 'Sweden':['Swedish'],
  'Mexico':['Mexican'], 'Argentina':['Argentinian','Argentine'], 'Brazil':['Brazilian'],
  'Germany':['German'], 'Italy':['Italian'], 'Spain':['Spanish'], 'France':['French'],
  'Portugal':['Portuguese'], 'Netherlands':['Dutch'], 'Japan':['Japanese'],
  'United States':['American'], 'Canada':['Canadian'],
  'Scotland':['Scottish'], 'Wales':['Welsh'], 'Northern Ireland':['Northern Irish'],
  'Ireland':['Irish'], 'Australia':['Australian'], 'New Zealand':['New Zealander'],
  'India':['Indian'], 'China':['Chinese'], 'South Korea':['South Korean'], 'North Korea':['North Korean'],
  'Indonesia':['Indonesian'], 'Malaysia':['Malaysian'], 'Thailand':['Thai'], 'Vietnam':['Vietnamese'],
  'Philippines':['Filipino'], 'Pakistan':['Pakistani'], 'Bangladesh':['Bangladeshi'], 'Nepal':['Nepalese'],
  'Egypt':['Egyptian'], 'South Africa':['South African'], 'Ghana':['Ghanaian'], 'Senegal':['Senegalese'],
  'Ivory Coast':['Ivorian'], 'Morocco':['Moroccan'], 'Algeria':['Algerian'], 'Tunisia':['Tunisian'],
  'Cameroon':['Cameroonian'], 'Kenya':['Kenyan'], 'Ethiopia':['Ethiopian'], 'Tanzania':['Tanzanian'],
  'Uganda':['Ugandan'], 'Zimbabwe':['Zimbabwean'], 'Zambia':['Zambian'], 'Sudan':['Sudanese'],
  'Norway':['Norwegian'], 'Denmark':['Danish'], 'Finland':['Finnish'], 'Iceland':['Icelandic'],
  'Poland':['Polish'], 'Czech Republic':['Czech'], 'Czechia':['Czech'], 'Hungary':['Hungarian'],
  'Romania':['Romanian'], 'Bulgaria':['Bulgarian'], 'Greece':['Greek'], 'Turkey':['Turkish'],
  'Russia':['Russian'], 'Ukraine':['Ukrainian'], 'Belarus':['Belarusian'], 'Croatia':['Croatian'],
  'Serbia':['Serbian'], 'Slovenia':['Slovenian'], 'Slovakia':['Slovak'], 'Switzerland':['Swiss'],
  'Austria':['Austrian'], 'Belgium':['Belgian'], 'Luxembourg':['Luxembourgish'],
  'Saudi Arabia':['Saudi'], 'United Arab Emirates':['Emirati'], 'Qatar':['Qatari'], 'Kuwait':['Kuwaiti'],
  'Israel':['Israeli'], 'Jordan':['Jordanian'], 'Lebanon':['Lebanese'], 'Iraq':['Iraqi'], 'Iran':['Iranian'],
  'Colombia':['Colombian'], 'Chile':['Chilean'], 'Peru':['Peruvian'], 'Uruguay':['Uruguayan'],
  'Ecuador':['Ecuadorian'], 'Venezuela':['Venezuelan'], 'Bolivia':['Bolivian'], 'Paraguay':['Paraguayan'],
  'Costa Rica':['Costa Rican'], 'Panama':['Panamanian'], 'Jamaica':['Jamaican'],
  'Trinidad and Tobago':['Trinidadian and Tobagonian'], 'USA':['American'], 'UAE':['Emirati'],
});
// Source-supported seed only; neutral club name is used for all other clubs.
export const SUPPORTER_IDENTITIES = Object.freeze({
  'Barcelona':{officialName:'FC Barcelona',preferred:'Culer',alternatives:[],context:'Catalan',source:'https://www.fcbarcelona.com/en/news/1117030/soc-culer-an-initiative-to-celebrate-the-clubs-115th-anniversary',verified:true},
  'FC Barcelona':{officialName:'FC Barcelona',preferred:'Culer',alternatives:[],context:'Catalan',source:'https://www.fcbarcelona.com/en/news/1117030/soc-culer-an-initiative-to-celebrate-the-clubs-115th-anniversary',verified:true},
  'Real Madrid':{officialName:'Real Madrid CF',preferred:'Madridista',alternatives:[],context:'Spanish',source:'https://www.realmadrid.com/en-US/the-club/fan-clubs/bielorrusia--uros-blancos',verified:true},
  'Arsenal':{officialName:'Arsenal Football Club',preferred:'Gunners',alternatives:['Gunner','Gooner'],context:'English',source:'https://www.arsenal.com/feature/why-are-arsenal-fans-called-gooners-aQBVA3R04jwH',verified:true}, // user-directed display name: "Gunners", not "Gooner(s)"
  'Atlético Madrid':{officialName:'Club Atlético de Madrid',preferred:'Colchonero',alternatives:['Colchoneros'],context:'Spanish'},
  'AC Milan':{officialName:'Associazione Calcio Milan',preferred:'Rossonero',alternatives:['Rossoneri'],context:'Italian'},
  'Juventus':{officialName:'Juventus Football Club',preferred:'Bianconero',alternatives:['Juventino'],context:'Italian'},
  'AS Roma':{officialName:'Associazione Sportiva Roma',preferred:'Romanista',alternatives:['Giallorosso'],context:'Italian'},
  'Lazio':{officialName:'Società Sportiva Lazio',preferred:'Laziale',alternatives:['Biancoceleste'],context:'Italian'},
  'Ajax':{officialName:'Amsterdamsche Football Club Ajax',preferred:'Ajacied',alternatives:['Ajacieden'],context:'Dutch'},
  'Manchester City':{officialName:'Manchester City',preferred:'Citizens',alternatives:['Cityzens'],context:'English'},
  'Manchester United':{officialName:'Manchester United',preferred:'Red Devils fan',alternatives:['Red Devils'],context:'English'},
  'West Ham':{officialName:'West Ham United',preferred:'Hammers',alternatives:['Irons'],context:'English'},
  'Leicester':{officialName:'Leicester City',preferred:'Foxes',alternatives:[],context:'English'},
  'Wrexham AFC':{officialName:'Wrexham AFC',preferred:'Red Dragons',alternatives:[],context:'Welsh'},
  'Enyimba FC':{officialName:'Enyimba International FC',preferred:"People's Elephants",alternatives:[],context:'Nigerian'},
  'Al Hilal (الهلال)':{officialName:'Al Hilal',preferred:"Al-Za'eem",alternatives:[],context:'Saudi'},
  'Paris Saint-Germain (PSG)':{officialName:'Paris Saint-Germain',preferred:'Parisians',alternatives:[],context:'French'},
  'Olympique de Marseille (OM)':{officialName:'Olympique de Marseille',preferred:'Phocaeans',alternatives:[],context:'French'},
  'Celtic':{officialName:'Celtic FC',preferred:'Bhoys',alternatives:['Hoops'],context:'Scottish'},
  'Rangers':{officialName:'Rangers FC',preferred:'Gers',alternatives:[],context:'Scottish'},
  'Chelsea':{officialName:'Chelsea Football Club',preferred:'World Champion',alternatives:['World Champions','Blues'],context:'English',source:'https://www.chelseafc.com/en/news/article/120-generational-support-the-niditch-family',verified:true}, // user-directed display name: "World Champions", not "Blue"
  'Inter Milan':{officialName:'FC Internazionale Milano',preferred:'Nerazzurro',alternatives:['Interista'],context:'Italian',source:'https://www.inter.it/en/news/interista-loyalty-program-inter',verified:true},
  'Sevilla FC':{officialName:'Sevilla FC',preferred:'Sevillista',alternatives:[],context:'Supporter name',source:'https://www.laliga.com/en-US/news/origen-apodo-aficionados-sevilla-fc-real-betis',verified:true},
  'Real Betis Balompié':{officialName:'Real Betis Balompié',preferred:'Bético',alternatives:[],context:'Supporter name',source:'https://www.laliga.com/en-US/news/origen-apodo-aficionados-sevilla-fc-real-betis',verified:true},
  'SL Benfica':{officialName:'SL Benfica',preferred:'Benfiquista',alternatives:[],context:'Supporter name',source:'https://en.wikipedia.org/wiki/Big_Three_(Portugal)',verified:true},
  'FC Porto':{officialName:'FC Porto',preferred:'Portista',alternatives:[],context:'Supporter name',source:'https://en.wikipedia.org/wiki/Big_Three_(Portugal)',verified:true},
  'Sporting CP (Lisbon)':{officialName:'Sporting CP (Lisbon)',preferred:'Sportinguista',alternatives:[],context:'Supporter name',source:'https://en.wikipedia.org/wiki/Big_Three_(Portugal)',verified:true},
  'Olympique Lyonnais (Lyon)':{officialName:'Olympique Lyonnais (Lyon)',preferred:'Gone',alternatives:[],context:'Supporter name',source:'https://www.uefa.com/uefachampionsleague/news/0253-0d81fb226eb2-ac5dd8384727-1000--champions-league-round-of-16-nicknames-stats-and-fun/',verified:true},
  'Aston Villa':{officialName:'Aston Villa',preferred:'Villan',alternatives:[],context:'Supporter name',source:'https://archive.li/WBBYK',verified:true},
  'Everton':{officialName:'Everton',preferred:'Evertonian',alternatives:[],context:'Supporter name',source:'https://tvtropes.org/pmwiki/pmwiki.php/Main/FanCommunityNicknames',verified:true},
  'Liverpool':{officialName:'Liverpool',preferred:'Kopite',alternatives:[],context:'Supporter name',source:'https://tvtropes.org/pmwiki/pmwiki.php/Main/FanCommunityNicknames',verified:true},
});
export function formatFanIdentity(country,club) {
  const demonym=DEMONYMS[country]?.[0];
  const supporter=SUPPORTER_IDENTITIES[club]?.preferred || (club ? `${shortClubName(club)} fan` : 'Fan');
  return demonym ? `${demonym} ${supporter}` : supporter;
}
// Short, natural club names for fans whose club has no widely used supporter name ("Bayern fan", "BVB fan").
const SHORT_CLUB_NAMES = Object.freeze({
  'Bayern Munich':'Bayern','FC Bayern München':'Bayern','Borussia Dortmund':'BVB','Manchester City':'Man City','Manchester United':'Man United',
  'Tottenham Hotspur':'Spurs','Newcastle United':'Newcastle','Brighton & Hove Albion':'Brighton','Wolverhampton Wanderers':'Wolves',
  'Nottingham Forest':'Forest','Crystal Palace':'Palace','Leeds United':'Leeds','West Ham United':'West Ham','Paris Saint-Germain (PSG)':'PSG',
  'Paris Saint-Germain':'PSG','Olympique de Marseille (OM)':'Marseille','Bayer Leverkusen':'Leverkusen','Borussia Mönchengladbach':'Gladbach',
  'Eintracht Frankfurt':'Frankfurt','Athletic Club Bilbao':'Athletic','Valencia CF':'Valencia','Villarreal CF':'Villarreal',
  'Queens Park Rangers':'QPR','Atlético Madrid':'Atlético','AS Monaco':'Monaco','RB Leipzig':'Leipzig','Real Sociedad':'Sociedad',
});
export function shortClubName(club){
  if(!club) return '';
  const name=String(club).trim();
  if(SHORT_CLUB_NAMES[name]) return SHORT_CLUB_NAMES[name];
  const stripped=name.replace(/\s*\([^)]*\)\s*/g,' ').replace(/^(FC|AFC|CF|SC|AC|CD|SV|FK|BK|IF|AS|SSC|US|1\.\s*FC)\s+/i,'').replace(/\s+(FC|AFC|CF|SC|AC|CD|SV|FK|BK|IF)$/i,'').replace(/\s+/g,' ').trim();
  return stripped || name;
}
// Real supporter names only; every other club gets its short name plus "fan" (never an invented nickname).
export function clubSupporterName(club){return SUPPORTER_IDENTITIES[club]?.preferred || (club ? `${shortClubName(club)} fan` : 'Fan');}
// Citizen form (demonym) for every ISO 3166-1 alpha-2 region — "Nigerian", not "Nigeria".
export const DEMONYMS_BY_CODE=Object.freeze({
 AD:'Andorran',AE:'Emirati',AF:'Afghan',AG:'Antiguan and Barbudan',AI:'Anguillan',AL:'Albanian',AM:'Armenian',AO:'Angolan',AR:'Argentinian',AS:'American Samoan',AT:'Austrian',AU:'Australian',AW:'Aruban',AX:'Ålandic',AZ:'Azerbaijani',
 BA:'Bosnian',BB:'Barbadian',BD:'Bangladeshi',BE:'Belgian',BF:'Burkinabé',BG:'Bulgarian',BH:'Bahraini',BI:'Burundian',BJ:'Beninese',BL:'Saint Barthélemy',BM:'Bermudian',BN:'Bruneian',BO:'Bolivian',BQ:'Caribbean Dutch',BR:'Brazilian',BS:'Bahamian',BT:'Bhutanian',BW:'Botswanan',BY:'Belarusian',BZ:'Belizean',
 CA:'Canadian',CC:'Cocos Islander',CD:'Congolese',CF:'Central African',CG:'Congolese',CH:'Swiss',CI:'Ivorian',CK:'Cook Islander',CL:'Chilean',CM:'Cameroonian',CN:'Chinese',CO:'Colombian',CR:'Costa Rican',CU:'Cuban',CV:'Cabo Verdean',CW:'Curaçaoan',CX:'Christmas Islander',CY:'Cypriot',CZ:'Czech',
 DE:'German',DJ:'Djiboutian',DK:'Danish',DM:'Dominican',DO:'Dominican',DZ:'Algerian',
 EC:'Ecuadorian',EE:'Estonian',EG:'Egyptian',EH:'Sahrawi',ER:'Eritrean',ES:'Spanish',ET:'Ethiopian',
 FI:'Finnish',FJ:'Fijian',FK:'Falkland Islander',FM:'Micronesian',FO:'Faroese',FR:'French',
 GA:'Gabonese',GB:'British',GD:'Grenadian',GE:'Georgian',GF:'French Guianan',GG:'Guernseyan',GH:'Ghanaian',GI:'Gibraltarian',GL:'Greenlandic',GM:'Gambian',GN:'Guinean',GP:'Guadeloupean',GQ:'Equatorial Guinean',GR:'Greek',GS:'South Georgian',GT:'Guatemalan',GU:'Guamanian',GW:'Bissau-Guinean',GY:'Guyanese',
 HK:'Hong Konger',HN:'Honduran',HR:'Croatian',HT:'Haitian',HU:'Hungarian',
 ID:'Indonesian',IE:'Irish',IL:'Israeli',IM:'Manx',IN:'Indian',IQ:'Iraqi',IR:'Iranian',IS:'Icelandic',IT:'Italian',
 JE:'Jersey',JM:'Jamaican',JO:'Jordanian',JP:'Japanese',
 KE:'Kenyan',KG:'Kyrgyz',KH:'Cambodian',KI:'Kiribati',KM:'Comoran',KN:'Kittitian and Nevisian',KP:'North Korean',KR:'South Korean',KW:'Kuwaiti',KY:'Caymanian',KZ:'Kazakhstani',
 LA:'Lao',LB:'Lebanese',LC:'Saint Lucian',LI:'Liechtensteiner',LK:'Sri Lankan',LR:'Liberian',LS:'Basotho',LT:'Lithuanian',LU:'Luxembourgish',LV:'Latvian',LY:'Libyan',
 MA:'Moroccan',MC:'Monégasque',MD:'Moldovan',ME:'Montenegrin',MF:'Saint Martinois',MG:'Malagasy',MH:'Marshallese',MK:'Macedonian',ML:'Malian',MM:'Myanmar',MN:'Mongolian',MO:'Macanese',MP:'Northern Mariana Islander',MR:'Mauritanian',MS:'Montserratian',MT:'Maltese',MU:'Mauritian',MV:'Maldivian',MW:'Malawian',MX:'Mexican',MY:'Malaysian',MZ:'Mozambican',
 NA:'Namibian',NC:'New Caledonian',NE:'Nigerien',NF:'Norfolk Islander',NG:'Nigerian',NI:'Nicaraguan',NL:'Dutch',NO:'Norwegian',NP:'Nepalese',NR:'Nauruan',NU:'Niuean',NZ:'New Zealander',
 OM:'Omani',
 PA:'Panamanian',PE:'Peruvian',PF:'French Polynesian',PG:'Papua New Guinean',PH:'Filipino',PK:'Pakistani',PL:'Polish',PM:'Saint-Pierrais',PN:'Pitcairn Islander',PR:'Puerto Rican',PS:'Palestinian',PT:'Portuguese',PW:'Palauan',PY:'Paraguayan',
 QA:'Qatari',
 RE:'Réunionnais',RO:'Romanian',RS:'Serbian',RU:'Russian',RW:'Rwandan',
 SA:'Saudi',SB:'Solomon Islander',SC:'Seychellois',SD:'Sudanese',SE:'Swedish',SG:'Singaporean',SH:'Saint Helenian',SI:'Slovenian',SK:'Slovak',SL:'Sierra Leonean',SM:'Sammarinese',SN:'Senegalese',SO:'Somali',SR:'Surinamese',SS:'South Sudanese',ST:'São Toméan',SV:'Salvadoran',SX:'Sint Maartener',SY:'Syrian',SZ:'Swazi',
 TC:'Turks and Caicos Islander',TD:'Chadian',TG:'Togolese',TH:'Thai',TJ:'Tajik',TK:'Tokelauan',TL:'Timorese',TM:'Turkmen',TN:'Tunisian',TO:'Tongan',TR:'Turkish',TT:'Trinidadian and Tobagonian',TV:'Tuvaluan',TW:'Taiwanese',TZ:'Tanzanian',
 UA:'Ukrainian',UG:'Ugandan',US:'American',UY:'Uruguayan',UZ:'Uzbek',
 VA:'Vatican',VC:'Vincentian',VE:'Venezuelan',VG:'British Virgin Islander',VI:'US Virgin Islander',VN:'Vietnamese',VU:'Vanuatuan',
 WF:'Wallisian',WS:'Samoan',
 XK:'Kosovar',YE:'Yemeni',YT:'Mahoran',ZA:'South African',ZM:'Zambian',ZW:'Zimbabwean',
});
export function countryDisplay(code){
 if(typeof code!=='string'||!/^[A-Z]{2}$/.test(code)||['XX','ZZ'].includes(code))return null;
 try {const name=new Intl.DisplayNames(undefined,{type:'region'}).of(code);if(!name||name===code)return null;return {name,flag:String.fromCodePoint(...[...code].map(c=>0x1F1E6+c.charCodeAt(0)-65)),demonym:DEMONYMS_BY_CODE[code]||DEMONYMS[name]?.[0]||null}}catch{return null}
}
// Citizen form for a region code or country name — "Nigerian", "English", "American"…
export function demonymFor(codeOrName){
 if(typeof codeOrName!=='string'||!codeOrName.trim())return null;
 const s=codeOrName.trim();
 return DEMONYMS_BY_CODE[s]||DEMONYMS[s]?.[0]||countryDisplay(s.toUpperCase())?.demonym||null;
}
// Country name -> {name, flag, demonym}. Fallback when only the country NAME is known
// (older profiles have no region code): resolves the flag via Intl region display names.
let NAME_TO_CODE=null;
function nameToCodeMap(){
 if(NAME_TO_CODE)return NAME_TO_CODE;
 NAME_TO_CODE={};
 try{const dn=new Intl.DisplayNames(undefined,{type:'region'});
  for(const code of Object.keys(DEMONYMS_BY_CODE)){
   try{const n=dn.of(code);if(n&&n!==code)NAME_TO_CODE[n.toLowerCase()]=code;}catch{/* skip unknown code */}
  }}catch{/* older engines: name lookup degrades to demonym-only */}
 return NAME_TO_CODE;
}
export function countryFromName(name){
 if(typeof name!=='string'||!name.trim())return null;
 const trimmed=name.trim();
 const UK_NATIONS={england:'GB',scotland:'GB',wales:'GB','northern ireland':'GB',uk:'GB','united kingdom':'GB'};
 const code=nameToCodeMap()[trimmed.toLowerCase()]||UK_NATIONS[trimmed.toLowerCase()]||null;
 const base=code?countryDisplay(code):null;
 return {name:trimmed,flag:base?.flag||null,demonym:DEMONYMS[trimmed]?.[0]||base?.demonym||null};
}

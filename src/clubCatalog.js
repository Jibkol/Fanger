import records from './clubCatalogData.json';

const aliasesByName = {
  'Paris Saint-Germain': ['PSG', 'Paris SG', 'Paris'],
  'Borussia Dortmund': ['BVB', 'Dortmund', 'Die Schwarzgelben'],
  'Juventus': ['Juve', 'Juventus FC', 'La Vecchia Signora'],
  'Ajax': ['Ajax Amsterdam', 'AFC Ajax', 'De Godenzonen'],
  'FC Porto': ['Porto', 'FCP', 'Dragões'],
  'Olympique de Marseille': ['Marseille', 'OM'],
  'Tottenham Hotspur': ['Tottenham', 'Spurs', 'THFC'],
  'Liverpool FC': ['Liverpool', 'LFC', 'The Reds'],
  'Manchester United': ['Man United', 'Man Utd', 'MUFC', 'The Red Devils'],
  'Manchester City': ['Man City', 'MCFC', 'City'],
  'FC Barcelona': ['Barcelona', 'Barça', 'Barca', 'Blaugrana'],
  'Real Madrid': ['Real Madrid CF', 'Los Blancos', 'Madrid'],
  'Atletico Madrid': ['Atlético Madrid', 'Atletico de Madrid', 'Atleti', 'Atlético de Madrid'],
  'Bayern Munich': ['FC Bayern München', 'Bayern München', 'FC Bayern'],
  'Inter Milan': ['Inter', 'FC Internazionale Milano', 'Internazionale', 'Nerazzurri'],
  'AC Milan': ['Milan', 'A.C. Milan', 'Rossoneri'],
};
const displayNames = {'Liverpool FC':'Liverpool','FC Barcelona':'Barcelona','Atletico Madrid':'Atlético Madrid'};

export const CLUB_CATALOG = records.map(record => ({
  ...record,
  name: displayNames[record.sourceName] || record.name,
  aliases: [...new Set([...(record.aliases || []), ...(aliasesByName[record.sourceName] || [])])],
}));
export const CLUB_CATALOG_SOURCE = {
  snapshot: '2026-12-10',
  total: CLUB_CATALOG.length,
  footyLogos: 'https://www.footylogos.com/packs',
  footyLogosRights: 'https://www.footylogos.com/logo-usage-right',
  supplementalRepository: 'https://github.com/JoseArroyave/football-logos',
  supplementalLicense: 'https://github.com/JoseArroyave/football-logos/blob/main/LICENSE',
};

// Accent-insensitive matching without changing canonical names or identity data.
export const normalizeClubSearch = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export const clubMatchesQuery = (club, query) => normalizeClubSearch(`${club.name} ${club.sourceName || ''} ${club.country || ''} ${club.league || ''} ${(club.aliases || []).join(' ')}`).includes(normalizeClubSearch(query));

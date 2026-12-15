import records from './featuredClubsData.json';

const aliasesByName = {
  'Chelsea': ['Chelsea FC','CFC','The Blues'],
  'Arsenal': ['Arsenal FC','AFC','The Gunners'],
  'Manchester United': ['Man United','Man Utd','MUFC','The Red Devils'],
  'Tottenham Hotspur': ['Tottenham','Spurs','THFC'],
  'Liverpool FC': ['Liverpool','LFC','The Reds'],
  'Manchester City': ['Man City','MCFC','City'],
  'Real Madrid': ['Real Madrid CF','Los Blancos','Madrid'],
  'FC Barcelona': ['Barcelona','Barça','Barca','Blaugrana'],
  'Atletico Madrid': ['Atlético Madrid','Atletico de Madrid','Atleti','Atlético de Madrid'],
  'Bayern Munich': ['FC Bayern München','Bayern München','FC Bayern'],
  'Inter Milan': ['Inter','FC Internazionale Milano','Internazionale','Nerazzurri'],
  'AC Milan': ['Milan','A.C. Milan','Rossoneri'],
};

const displayNames = {'Liverpool FC':'Liverpool','FC Barcelona':'Barcelona','Atletico Madrid':'Atlético Madrid'};
export const FEATURED_CLUBS = records.map(record => ({
  ...record,
  name: displayNames[record.sourceName] || record.name,
  aliases: aliasesByName[record.sourceName] || [],
}));

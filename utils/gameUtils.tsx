/// <reference types="webpack-env" />

import { Ranking } from '@/utils/apiMappers';

// Utility to dynamically load all logos
export const loadTeamLogos = (assetsLink: __WebpackModuleApi.RequireContext): Record<string, any> => {
  const teamLogos: Record<string, any> = {};
  assetsLink.keys().forEach((fileName) => {
    const teamName = fileName
      .replace('./', '') // Remove './' from the beginning
      .replace(/\.\w+$/, '') // Remove the file extension
      .replace(/\s+/g, '') // Remove spaces
      .toLowerCase(); // Normalize to lowercase
    teamLogos[teamName] = assetsLink(fileName);
  });
  return teamLogos;
};

// The API sometimes uses abbreviations/alternate names; map them to the bundled logo keys
const TEAM_LOGO_ALIASES: Record<string, string> = {
  asu: 'arizonastate',
  fsu: 'floridastate',
  gcu: 'grandcanyon',
  unh: 'newhampshire',
  mississippi: 'olemiss',
  'dominican(ca)': 'dominican',
  texaschristian: 'tcu',
};

// Utility to get the team logo path
export const getTeamLogo = (teamLogos: Record<string, any>, teamName: string): any => {
  // Special case for TBD with conference context
  if (teamName === 'TBD_MCLA') {
    return teamLogos['tbd_mcla'] || teamLogos.placeholder;
  }
  if (teamName === 'TBD_SELC') {
    return teamLogos['tbd_selc'] || teamLogos.placeholder;
  }
  
  const formattedName = teamName.replace(/\s+/g, '').toLowerCase();
  return teamLogos[formattedName] || teamLogos[TEAM_LOGO_ALIASES[formattedName]] || teamLogos.placeholder;
};

// Prefer a logo URL supplied by the API, otherwise fall back to the bundled logo
export const getTeamLogoSource = (teamLogos: Record<string, any>, teamName: string, logoUrl?: string | null): any => {
  return logoUrl ? { uri: logoUrl } : getTeamLogo(teamLogos, teamName);
};

// Utility to get rankings for a team on a specific date
export const getRankingForTeamOnDate = (
  rankings: Ranking[],
  teamName: string,
  gameDate: string
): number | null => {
  if (!rankings.length) {
    return null;
  }

  const gameTime = new Date(gameDate).getTime();

  // Find the latest ranking published before or on the game date
  const applicableRanking = rankings
    .filter((ranking) => new Date(ranking.date).getTime() <= gameTime)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];

  const match = applicableRanking?.rankedTeams?.find(
    (entry) => entry.team.toLowerCase() === teamName.toLowerCase()
  );
  return match ? match.rank : null;
};

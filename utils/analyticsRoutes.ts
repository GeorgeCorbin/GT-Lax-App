type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string => Array.isArray(value) ? value[0] ?? '' : value ?? '';

/** Semantic, lowercase screen names sent to analytics (independent of file-name casing). */
export function analyticsScreenForPath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (path === '/' || path === '/index' || path === '/(tabs)' || path === '/(tabs)/index') return 'news';
  if (path === '/schedule' || path === '/(tabs)/schedule') return 'schedule';
  if (path === '/roster' || path === '/(tabs)/roster') return 'roster';
  if (path === '/more' || path === '/(tabs)/more') return 'more';
  if (path === '/news/articles') return 'article';
  if (path === '/schedule/gamecard') return 'game';
  if (path.startsWith('/roster/')) return 'player';
  if (path === '/more/teamhistory') return 'team-history';
  if (path === '/more/leagueinfo') return 'league-info';
  if (path === '/more/teamsuccess') return 'team-success';
  if (path === '/more/studentboard') return 'student-board';
  if (path === '/more/coachingstaff') return 'coaching-staff';
  if (path === '/requestnotificationscreen') return 'notification-setup';
  if (path === '/+not-found') return 'not-found';
  return 'other';
}

/** Extract the public content item represented by detail routes, when there is one. */
export function analyticsContentForPath(
  pathname: string,
  params: SearchParams
): { targetType: 'article' | 'player' | 'game' | 'about'; targetId: string } | null {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (path === '/news/articles') {
    const targetId = first(params.slug) || first(params.id);
    return targetId ? { targetType: 'article', targetId } : null;
  }
  if (path.startsWith('/roster/')) {
    const targetId = first(params.playerSlug) || path.split('/')[2] || '';
    return targetId ? { targetType: 'player', targetId } : null;
  }
  if (path === '/schedule/gamecard') {
    try {
      const game = JSON.parse(first(params.game)) as { id?: unknown };
      return typeof game.id === 'string' && game.id ? { targetType: 'game', targetId: game.id } : null;
    } catch {
      return null;
    }
  }
  const aboutTargets: Record<string, string> = {
    '/more/teamhistory': 'team-history',
    '/more/leagueinfo': 'league-info',
    '/more/teamsuccess': 'team-success',
    '/more/studentboard': 'student-board',
    '/more/coachingstaff': 'coaching-staff',
  };
  return aboutTargets[path] ? { targetType: 'about', targetId: aboutTargets[path] } : null;
}

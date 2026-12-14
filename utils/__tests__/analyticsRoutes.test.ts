import { describe, expect, it } from '@jest/globals';
import { analyticsContentForPath, analyticsScreenForPath } from '../analyticsRoutes';

describe('analytics route mapping', () => {
  it('maps tab and detail routes to stable lowercase screen names', () => {
    expect(analyticsScreenForPath('/')).toBe('news');
    expect(analyticsScreenForPath('/Schedule')).toBe('schedule');
    expect(analyticsScreenForPath('/news/Articles')).toBe('article');
    expect(analyticsScreenForPath('/schedule/GameCard')).toBe('game');
    expect(analyticsScreenForPath('/roster/jane-doe')).toBe('player');
    expect(analyticsScreenForPath('/more/TeamHistory')).toBe('team-history');
    expect(analyticsScreenForPath('/RequestNotificationScreen')).toBe('notification-setup');
  });

  it('uses the article slug as the content identifier', () => {
    expect(analyticsContentForPath('/news/Articles', { slug: 'winter-recap', id: '123' })).toEqual({
      targetType: 'article',
      targetId: 'winter-recap',
    });
    expect(analyticsContentForPath('/news/Articles', { slug: '', id: '123' })).toEqual({ targetType: 'article', targetId: '123' });
  });

  it('uses player slugs and game ids without storing titles or serialized screen params', () => {
    expect(analyticsContentForPath('/roster/jane-doe', { playerSlug: 'jane-doe' })).toEqual({ targetType: 'player', targetId: 'jane-doe' });
    expect(analyticsContentForPath('/schedule/GameCard', { game: JSON.stringify({ id: 'game-1', title: 'Private working title' }) })).toEqual({
      targetType: 'game',
      targetId: 'game-1',
    });
  });

  it('maps static information pages to about content', () => {
    expect(analyticsContentForPath('/more/LeagueInfo', {})).toEqual({ targetType: 'about', targetId: 'league-info' });
    expect(analyticsContentForPath('/more/CoachingStaff', {})).toEqual({ targetType: 'about', targetId: 'coaching-staff' });
  });

  it('returns no content event for list screens or malformed game params', () => {
    expect(analyticsContentForPath('/Schedule', {})).toBeNull();
    expect(analyticsContentForPath('/schedule/GameCard', { game: 'not json' })).toBeNull();
  });
});

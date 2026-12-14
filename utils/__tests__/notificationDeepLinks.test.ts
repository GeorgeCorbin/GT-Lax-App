import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('expo-notifications', () => ({
  clearLastNotificationResponse: jest.fn(),
  getLastNotificationResponse: jest.fn(),
}));
const mockNotifications = jest.requireMock('expo-notifications') as Record<string, jest.Mock<(...args: unknown[]) => any>>;

import { notificationDestination, openInitialNotificationResponse, openNotificationResponse } from '../notificationDeepLinks';

const response = (identifier: string, data: Record<string, unknown>) =>
  ({ notification: { request: { identifier, content: { data } } } }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('notificationDestination', () => {
  it('opens articles by slug, including the first article of a digest', () => {
    expect(notificationDestination({ type: 'article', slug: 'big-win' })).toEqual({ pathname: '/news/Articles', params: { slug: 'big-win' } });
    expect(notificationDestination({ type: 'articles', slugs: ['a', 'b'] })).toEqual({ pathname: '/news/Articles', params: { slug: 'a' } });
  });

  it('opens games by id, including FCM data where arrays arrive as JSON strings', () => {
    expect(notificationDestination({ type: 'game', gameId: 'g1' })).toEqual({ pathname: '/schedule/GameCard', params: { gameId: 'g1' } });
    expect(notificationDestination({ type: 'games', gameIds: '["g2","g3"]' })).toEqual({ pathname: '/schedule/GameCard', params: { gameId: 'g2' } });
  });

  it('returns null for announcements without a destination and for bad data', () => {
    expect(notificationDestination({ type: 'none' })).toBeNull();
    expect(notificationDestination({ type: 'article' })).toBeNull();
    expect(notificationDestination(null)).toBeNull();
    expect(notificationDestination(['x'])).toBeNull();
  });
});

describe('opening notifications', () => {
  it('routes a tap once and clears the stored response', () => {
    const router = { push: jest.fn() };
    expect(openNotificationResponse(response('n1', { type: 'article', slug: 'big-win' }), router)).toBe(true);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/news/Articles', params: { slug: 'big-win' } });
    expect(mockNotifications.clearLastNotificationResponse).toHaveBeenCalled();
    // The same response also arriving through the listener does nothing
    expect(openNotificationResponse(response('n1', { type: 'article', slug: 'big-win' }), router)).toBe(false);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('does not crash when navigation is not ready', () => {
    const router = { push: jest.fn(() => { throw new Error('not mounted'); }) };
    expect(openNotificationResponse(response('n2', { type: 'game', gameId: 'g1' }), router)).toBe(false);
  });

  it('opens the notification that launched the app', () => {
    const router = { push: jest.fn() };
    mockNotifications.getLastNotificationResponse.mockReturnValueOnce(response('n3', { type: 'game', gameId: 'g9' }));
    expect(openInitialNotificationResponse(router)).toBe(true);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/schedule/GameCard', params: { gameId: 'g9' } });
    mockNotifications.getLastNotificationResponse.mockReturnValueOnce(null);
    expect(openInitialNotificationResponse(router)).toBe(false);
  });
});

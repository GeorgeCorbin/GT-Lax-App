import * as Notifications from 'expo-notifications';

type RouterLike = {
  push: (href: any) => void;
};

const handledResponses = new Set<string>();

const stringValue = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : null;

const firstValue = (value: unknown): string | null => {
  const direct = stringValue(value);
  if (direct) {
    if (direct.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(direct);
        if (Array.isArray(parsed)) return firstValue(parsed[0]);
      } catch {}
    }
    return direct;
  }
  if (Array.isArray(value)) return firstValue(value[0]);
  return null;
};

export function notificationDestination(data: unknown): { pathname: string; params: Record<string, string> } | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const input = data as Record<string, unknown>;
  const type = stringValue(input.type);
  if (type === 'article' || type === 'articles') {
    const slug = firstValue(input.slug) ?? firstValue(input.slugs);
    return slug ? { pathname: '/news/Articles', params: { slug } } : null;
  }
  if (type === 'game' || type === 'games') {
    const gameId = firstValue(input.gameId) ?? firstValue(input.gameIds);
    return gameId ? { pathname: '/schedule/GameCard', params: { gameId } } : null;
  }
  return null;
}

/**
 * Route a tapped notification exactly once. Cold-start responses can also arrive through the
 * listener, so responses are remembered per process, and the stored "last response" is cleared
 * so a later launch doesn't reopen the same screen.
 */
export function openNotificationResponse(response: Notifications.NotificationResponse, router: RouterLike): boolean {
  const identifier = response.notification.request.identifier;
  if (handledResponses.has(identifier)) return false;
  handledResponses.add(identifier);
  try {
    Notifications.clearLastNotificationResponse();
  } catch {}
  const destination = notificationDestination(response.notification.request.content.data);
  if (!destination) return false;
  try {
    router.push(destination);
  } catch (error) {
    // Navigation isn't ready yet (very early cold start): the app simply opens normally
    console.warn('Could not open the notification destination:', error instanceof Error ? error.message : error);
    return false;
  }
  return true;
}

/** Open the response that launched the app, if any. */
export function openInitialNotificationResponse(router: RouterLike): boolean {
  try {
    const response = Notifications.getLastNotificationResponse();
    return response ? openNotificationResponse(response, router) : false;
  } catch {
    return false;
  }
}

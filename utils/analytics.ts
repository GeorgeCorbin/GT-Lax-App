import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { getMobileApiKey, getMobileApiUrl } from '@/utils/config';

// Device information is best-effort. Requiring the module inside a guard keeps an
// accidentally shipped JavaScript-only update usable in an older native binary.
let Device: typeof import('expo-device') | null = null;
try {
  Device = require('expo-device') as typeof import('expo-device');
} catch {
  Device = null;
}

const INSTALL_ID_KEY = 'mobileAnalytics.installId.v1';
const QUEUE_KEY = 'mobileAnalytics.eventQueue.v1';
const BATCH_SIZE = 50;
const MAX_QUEUE_SIZE = 200;
const FLUSH_INTERVAL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;
const TARGET_RE = /^[A-Za-z0-9._:+-]{1,120}$/;
const SCREEN_RE = /^[a-z0-9][a-z0-9/_-]{0,79}$/;

type EventName =
  | 'app_open'
  | 'app_background'
  | 'screen_view'
  | 'content_view'
  | 'external_link'
  | 'refresh'
  | 'api_error'
  | 'notification_open';

type MetadataValue = string | number | boolean;

type QueuedEvent = {
  id: string;
  name: EventName;
  occurredAt: string;
  appVersion: string;
  platform: string;
  osVersion: string;
  screen?: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, MetadataValue>;
};

// The identifier is random but not security-sensitive; it exists only to avoid
// sending every event as a separate request and to count installs together.
function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

let installId: string | null = null;
let queue: QueuedEvent[] = [];
let preparePromise: Promise<void> | null = null;
let flushing = false;
let initialized = false;
let foregroundStartedAt = Date.now();
let lastScreen = '';
let lastScreenAt = 0;

const configuredBaseUrl = getMobileApiUrl();
const useDevWebProxy = Platform.OS === 'web' && __DEV__;
const baseUrl = useDevWebProxy ? '' : configuredBaseUrl;
const apiKey = getMobileApiKey();
// Development traffic (including the developer's own device) should not pollute
// production analytics. Release/TestFlight/App Store builds have __DEV__ = false.
const enabled = !__DEV__ && !!baseUrl && !!apiKey;

async function prepare(): Promise<void> {
  if (preparePromise) return preparePromise;
  preparePromise = (async () => {
    try {
      const [storedInstallId, storedQueue] = await Promise.all([
        AsyncStorage.getItem(INSTALL_ID_KEY),
        AsyncStorage.getItem(QUEUE_KEY),
      ]);
      installId = storedInstallId || uuid();
      if (!storedInstallId) await AsyncStorage.setItem(INSTALL_ID_KEY, installId);
      if (storedQueue) {
        const parsed: unknown = JSON.parse(storedQueue);
        if (Array.isArray(parsed)) queue = parsed.filter((event): event is QueuedEvent => !!event && typeof event === 'object');
      }
    } catch {
      installId = installId || uuid();
      queue = [];
    }
  })();
  return preparePromise;
}

async function persistQueue(): Promise<void> {
  try {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-MAX_QUEUE_SIZE)));
  } catch {
    // Analytics must never affect app use.
  }
}

function deviceSnapshot() {
  try {
    const type = !Device
      ? 'unknown'
      : Device.deviceType === Device.DeviceType.PHONE
        ? 'phone'
        : Device.deviceType === Device.DeviceType.TABLET
          ? 'tablet'
          : Device.deviceType === Device.DeviceType.TV
            ? 'tv'
            : Device.deviceType === Device.DeviceType.DESKTOP
              ? 'desktop'
              : 'unknown';
    return {
      platform: Platform.OS,
      appVersion: Constants.expoConfig?.version ?? '0.0.0',
      osVersion: Device?.osVersion ?? String(Platform.Version ?? ''),
      model: Device?.modelName ?? '',
      type,
    };
  } catch {
    return {
      platform: Platform.OS,
      appVersion: Constants.expoConfig?.version ?? '0.0.0',
      osVersion: String(Platform.Version ?? ''),
      model: '',
      type: 'unknown',
    };
  }
}

async function getInstallId(): Promise<string> {
  await prepare();
  return installId as string;
}

function trimQueue(): void {
  if (queue.length > MAX_QUEUE_SIZE) queue = queue.slice(queue.length - MAX_QUEUE_SIZE);
}

export async function flushAnalytics(): Promise<void> {
  if (!enabled || flushing) return;
  await prepare();
  if (queue.length === 0) return;
  flushing = true;
  const batch = queue.slice(0, BATCH_SIZE);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}/api/v1/analytics`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({
        installId: await getInstallId(),
        device: deviceSnapshot(),
        events: batch,
      }),
      signal: controller.signal,
    });
    const permanentFailure = response.status >= 400 && response.status < 500 && response.status !== 429;
    if (response.ok || permanentFailure) {
      const sent = new Set(batch.map((event) => event.id));
      queue = queue.filter((event) => !sent.has(event.id));
      await persistQueue();
    }
  } catch {
    // Offline events stay queued for the next foreground/background flush.
  } finally {
    clearTimeout(timeout);
    flushing = false;
  }
}

export function trackEvent(
  name: EventName,
  options: {
    screen?: string;
    targetType?: string;
    targetId?: string;
    metadata?: Record<string, MetadataValue>;
  } = {}
): void {
  if (!enabled) return;
  if (options.screen && !SCREEN_RE.test(options.screen)) return;
  if (options.targetId && !TARGET_RE.test(options.targetId)) return;
  const device = deviceSnapshot();
  const event: QueuedEvent = {
    id: uuid(),
    name,
    occurredAt: new Date().toISOString(),
    appVersion: device.appVersion,
    platform: device.platform,
    osVersion: device.osVersion,
    ...(options.screen ? { screen: options.screen } : {}),
    ...(options.targetType ? { targetType: options.targetType } : {}),
    ...(options.targetId ? { targetId: options.targetId } : {}),
    ...(options.metadata ? { metadata: options.metadata } : {}),
  };
  void prepare().then(() => {
    queue.push(event);
    trimQueue();
    void persistQueue();
    if (queue.length >= BATCH_SIZE) void flushAnalytics();
  });
}

export function trackScreenView(screen: string, previousScreen?: string): void {
  const normalized = screen.toLowerCase();
  const now = Date.now();
  // Route effects can fire twice around a fast redirect; a one-second guard keeps
  // that implementation detail out of the metrics without hiding real navigation.
  if (normalized === lastScreen && now - lastScreenAt < 1000) return;
  const previous = previousScreen ?? (lastScreen && lastScreen !== normalized ? lastScreen : undefined);
  lastScreen = normalized;
  lastScreenAt = now;
  trackEvent('screen_view', {
    screen: normalized,
    metadata: previous ? { previousScreen: previous } : undefined,
  });
}

export function trackContentView(targetType: 'article' | 'player' | 'game' | 'about' | 'album', targetId: string): void {
  trackEvent('content_view', { targetType, targetId });
}

export function trackExternalLink(url: string, linkType: 'website' | 'social' | 'email' | 'coverage' | 'other' = 'other'): void {
  const host = /^mailto:/i.test(url)
    ? 'email'
    : url
      .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
      .split(/[/?#]/)[0]
      .replace(/^www\./, '')
      .toLowerCase();
  if (!TARGET_RE.test(host)) return;
  trackEvent('external_link', { targetType: 'link', targetId: host, metadata: { linkType } });
}

export function trackRefresh(screen: string): void {
  trackEvent('refresh', { screen: screen.toLowerCase() });
}

export function trackNotificationOpen(notificationType = 'other'): void {
  trackEvent('notification_open', { metadata: { notificationType: notificationType.slice(0, 40) } });
}

export function trackApiError(endpoint: string, status?: number): void {
  const path = endpoint.split('?')[0];
  if (!path.startsWith('/api/')) return;
  trackEvent('api_error', {
    metadata: {
      endpoint: path.slice(0, 120),
      ...(typeof status === 'number' ? { status } : {}),
    },
  });
}

function trackForeground(coldStart: boolean): void {
  foregroundStartedAt = Date.now();
  trackEvent('app_open', { metadata: { coldStart } });
}

function trackBackground(): void {
  const seconds = Math.max(0, Math.round((Date.now() - foregroundStartedAt) / 1000));
  trackEvent('app_background', { metadata: { foregroundSeconds: seconds } });
}

/** Starts lifecycle tracking once per app process. Safe to call more than once. */
export function initializeAnalytics(): void {
  if (!enabled || initialized) return;
  initialized = true;
  void prepare().then(() => {
    trackForeground(true);
    void flushAnalytics();
  });

  let isBackgrounded = AppState.currentState === 'background';
  AppState.addEventListener('change', (state) => {
    if (state === 'active' && isBackgrounded) {
      isBackgrounded = false;
      trackForeground(false);
      void flushAnalytics();
    } else if (state === 'background' && !isBackgrounded) {
      isBackgrounded = true;
      trackBackground();
      void flushAnalytics();
    }
  });

  setInterval(() => {
    if (AppState.currentState === 'active') void flushAnalytics();
  }, FLUSH_INTERVAL_MS);
}

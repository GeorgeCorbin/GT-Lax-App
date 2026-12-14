import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null)),
    setItem: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
  },
}));
const mockApiSend = jest.fn<(...args: unknown[]) => Promise<unknown>>();
jest.mock('@/utils/apiClient', () => ({ apiSend: (...args: unknown[]) => mockApiSend(...args) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.3.0' } } }));
jest.mock('expo-application', () => ({ getIosIdForVendorAsync: async () => 'IDFV-1', getIosPushNotificationServiceEnvironmentAsync: async () => 'development' }));
jest.mock('expo-battery', () => ({ isAvailableAsync: async () => true, getBatteryLevelAsync: async () => 0.42 }));
jest.mock('expo-crypto', () => ({ randomUUID: () => '8f14e45f-ceea-467a-9575-6f6b2a3c1d2e' }));
jest.mock('expo-device', () => ({
  DeviceType: { PHONE: 1, TABLET: 2, TV: 3, DESKTOP: 4 }, deviceType: 1, modelName: 'iPhone 15', modelId: 'iPhone15,4',
  manufacturer: 'Apple', osVersion: '18.2', totalMemory: 6_000_000_000,
}));
jest.mock('expo-file-system/legacy', () => ({ getFreeDiskStorageAsync: async () => 1000, getTotalDiskCapacityAsync: async () => 5000 }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }], getCalendars: () => [{ timeZone: 'America/New_York' }] }));
jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: jest.fn(),
  getDevicePushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
}));
type MockFn = jest.Mock<(...args: unknown[]) => any>;
const mockNotifications = jest.requireMock('expo-notifications') as Record<string, MockFn>;

import {
  getPushInstallId,
  loadNotificationPreferences,
  registerPushDevice,
  updateNotificationPreferences,
} from '../pushNotifications';

const authorized = { granted: true, status: 'granted', ios: { status: 2 } };
const denied = { granted: false, status: 'denied', canAskAgain: false, ios: { status: 1 } };
const registered = (preferences = { articles: true, finalScores: true, gameReminders: true, announcements: true }) =>
  ({ success: true, data: { id: 'd1', installId: '8f14e45f-ceea-467a-9575-6f6b2a3c1d2e', provider: 'apns', platform: 'ios', preferences } });

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  mockNotifications.getPermissionsAsync.mockResolvedValue(authorized);
  mockNotifications.getDevicePushTokenAsync.mockResolvedValue({ type: 'ios', data: 'apns-token-123' });
  mockApiSend.mockResolvedValue(registered());
});

describe('install ID', () => {
  it('is created once and kept', async () => {
    const first = await getPushInstallId();
    expect(first).toBe('8f14e45f-ceea-467a-9575-6f6b2a3c1d2e');
    mockStore.set('pushNotifications.installId.v1', 'kept-id');
    expect(await getPushInstallId()).toBe('kept-id');
  });
});

describe('registerPushDevice', () => {
  it('registers the native APNs token with device facts and saved preferences', async () => {
    mockStore.set('pushNotifications.preferences.v1', JSON.stringify({ articles: false }));
    const result = await registerPushDevice();
    expect(result).toMatchObject({ registered: true });
    const [method, path, body] = mockApiSend.mock.calls[0] as [string, string, Record<string, any>];
    expect([method, path]).toEqual(['post', '/devices']);
    expect((body as Record<string, unknown>).apnsEnvironment).toBe('sandbox');
    expect(body).toMatchObject({
      installId: '8f14e45f-ceea-467a-9575-6f6b2a3c1d2e', provider: 'apns', platform: 'ios', pushToken: 'apns-token-123',
      appVersion: '1.3.0', notificationAuthorization: 'authorized',
      preferences: { articles: false, finalScores: true, gameReminders: true, announcements: true },
      device: { model: 'iPhone 15', osName: 'ios', vendorDeviceId: 'IDFV-1', batteryLevel: 42, timeZone: 'America/New_York', type: 'phone' },
    });
  });

  it('uses a rotated token passed by the listener instead of asking again', async () => {
    await registerPushDevice({ type: 'ios', data: 'rotated-token' } as never);
    expect(mockNotifications.getDevicePushTokenAsync).not.toHaveBeenCalled();
    expect((mockApiSend.mock.calls[0][2] as Record<string, unknown>).pushToken).toBe('rotated-token');
  });

  it('does not ask for a token when permission is denied, but reports the new status', async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue(denied);
    expect(await registerPushDevice()).toEqual({ registered: false, reason: 'denied' });
    expect(mockNotifications.getDevicePushTokenAsync).not.toHaveBeenCalled();
    expect(mockApiSend).toHaveBeenCalledWith('patch', '/devices/8f14e45f-ceea-467a-9575-6f6b2a3c1d2e', expect.objectContaining({ notificationAuthorization: 'denied' }));
  });

  it('never asks for permission itself', async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, status: 'undetermined', canAskAgain: true, ios: { status: 0 } });
    // requestPermissionsAsync isn't in the mock, so calling it would throw
    expect(await registerPushDevice()).toEqual({ registered: false, reason: 'undetermined' });
    expect(mockNotifications.getDevicePushTokenAsync).not.toHaveBeenCalled();
  });

  it('keeps the server preferences after registering', async () => {
    mockApiSend.mockResolvedValue(registered({ articles: true, finalScores: false, gameReminders: true, announcements: true }));
    await registerPushDevice();
    expect((await loadNotificationPreferences()).finalScores).toBe(false);
  });

  it('runs registrations one at a time so an older token cannot win', async () => {
    let release!: () => void;
    mockApiSend.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(registered()); }));
    const first = registerPushDevice({ type: 'ios', data: 'old-token' } as never);
    const second = registerPushDevice({ type: 'ios', data: 'new-token' } as never);
    await new Promise((r) => setTimeout(r, 0));
    expect(mockApiSend).toHaveBeenCalledTimes(1);
    release();
    await Promise.all([first, second]);
    expect(mockApiSend.mock.calls.map((c) => (c[2] as Record<string, unknown>).pushToken)).toEqual(['old-token', 'new-token']);
  });
});

describe('updateNotificationPreferences', () => {
  it('saves locally and syncs the change to the website', async () => {
    const next = await updateNotificationPreferences({ gameReminders: false });
    expect(next).toEqual({ articles: true, finalScores: true, gameReminders: false, announcements: true });
    expect(mockApiSend).toHaveBeenCalledWith('patch', '/devices/8f14e45f-ceea-467a-9575-6f6b2a3c1d2e', expect.objectContaining({ preferences: { gameReminders: false } }));
  });

  it('keeps the local choice when the website cannot be reached', async () => {
    mockApiSend.mockRejectedValue(new Error('offline'));
    await updateNotificationPreferences({ articles: false });
    expect((await loadNotificationPreferences()).articles).toBe(false);
  });
});

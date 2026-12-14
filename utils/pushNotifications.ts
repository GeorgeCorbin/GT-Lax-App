import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Application from 'expo-application';
import * as Battery from 'expo-battery';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import * as Localization from 'expo-localization';
import * as Notifications from 'expo-notifications';
import { Dimensions, PixelRatio, Platform } from 'react-native';
import { apiSend } from '@/utils/apiClient';

const INSTALL_ID_KEY = 'pushNotifications.installId.v1';
const PREFERENCES_KEY = 'pushNotifications.preferences.v1';

export type NotificationPreferences = {
  articles: boolean;
  finalScores: boolean;
  gameReminders: boolean;
  announcements: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  articles: true,
  finalScores: true,
  gameReminders: true,
  announcements: true,
};

type DeviceFacts = {
  model: string | null;
  hardwareModelId: string | null;
  type: string;
  manufacturer: string | null;
  osName: string;
  osVersion: string | null;
  vendorDeviceId: string | null;
  physicalMemoryBytes: number | null;
  screenWidthPx: number | null;
  screenHeightPx: number | null;
  availableStorageBytes: number | null;
  totalStorageBytes: number | null;
  batteryLevel: number | null;
  preferredLanguage: string | null;
  timeZone: string | null;
};

type RegisteredDevice = {
  id: string;
  installId: string;
  provider: string;
  platform: string;
  preferences: NotificationPreferences;
};

const deviceType = (): string => {
  switch (Device.deviceType) {
    case Device.DeviceType.PHONE: return 'phone';
    case Device.DeviceType.TABLET: return 'tablet';
    case Device.DeviceType.TV: return 'tv';
    case Device.DeviceType.DESKTOP: return 'desktop';
    default: return 'unknown';
  }
};

const nullOnError = async <T>(work: () => Promise<T>): Promise<T | null> => {
  try { return await work(); } catch { return null; }
};

export async function getPushInstallId(): Promise<string> {
  const existing = await AsyncStorage.getItem(INSTALL_ID_KEY);
  if (existing) return existing;
  const installId = Crypto.randomUUID();
  await AsyncStorage.setItem(INSTALL_ID_KEY, installId);
  return installId;
}

export async function loadNotificationPreferences(): Promise<NotificationPreferences> {
  try {
    const raw = await AsyncStorage.getItem(PREFERENCES_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      articles: typeof parsed.articles === 'boolean' ? parsed.articles : true,
      finalScores: typeof parsed.finalScores === 'boolean' ? parsed.finalScores : true,
      gameReminders: typeof parsed.gameReminders === 'boolean' ? parsed.gameReminders : true,
      announcements: typeof parsed.announcements === 'boolean' ? parsed.announcements : true,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

async function saveLocalNotificationPreferences(preferences: NotificationPreferences): Promise<void> {
  await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
}

function notificationAuthorization(permissions: Notifications.NotificationPermissionsStatus): string {
  if (Platform.OS === 'ios') {
    const status = permissions.ios?.status;
    if (status === Notifications.IosAuthorizationStatus.AUTHORIZED) return 'authorized';
    if (status === Notifications.IosAuthorizationStatus.PROVISIONAL || status === Notifications.IosAuthorizationStatus.EPHEMERAL) return 'provisional';
    if (status === Notifications.IosAuthorizationStatus.DENIED) return 'denied';
    return 'undetermined';
  }
  if (permissions.granted || permissions.status === 'granted') return 'authorized';
  if (permissions.status === 'denied' || permissions.canAskAgain === false) return 'denied';
  return 'undetermined';
}

const canUsePush = (authorization: string) => authorization === 'authorized' || authorization === 'provisional';

/** Apple treats development-build tokens as sandbox-only; the server must know which environment this build belongs to. */
async function apnsEnvironment(): Promise<'sandbox' | 'production' | null> {
  if (Platform.OS !== 'ios') return null;
  const env = await nullOnError(() => Application.getIosPushNotificationServiceEnvironmentAsync());
  if (env === 'development') return 'sandbox';
  if (env === 'production') return 'production';
  return null;
}

async function collectDeviceFacts(): Promise<DeviceFacts> {
  const screen = Dimensions.get('screen');
  const ratio = PixelRatio.get();
  const [vendorDeviceId, batteryLevel, availableStorageBytes, totalStorageBytes] = await Promise.all([
    Platform.OS === 'ios' ? nullOnError(() => Application.getIosIdForVendorAsync()) : Promise.resolve(null),
    nullOnError(async () => {
      if (!(await Battery.isAvailableAsync())) return null;
      const level = await Battery.getBatteryLevelAsync();
      return level >= 0 ? Math.round(level * 100) : null;
    }),
    nullOnError(() => FileSystem.getFreeDiskStorageAsync()),
    nullOnError(() => FileSystem.getTotalDiskCapacityAsync()),
  ]);
  const locale = Localization.getLocales()[0];
  const calendar = Localization.getCalendars()[0];
  return {
    model: Device.modelName ?? Device.productName ?? null,
    hardwareModelId: Platform.OS === 'ios' ? Device.modelId : null,
    type: deviceType(),
    manufacturer: Device.manufacturer ?? Device.brand ?? null,
    osName: Platform.OS,
    osVersion: Device.osVersion ?? (String(Platform.Version ?? '') || null),
    vendorDeviceId: vendorDeviceId ?? null,
    physicalMemoryBytes: Device.totalMemory ?? null,
    screenWidthPx: Math.round(screen.width * ratio),
    screenHeightPx: Math.round(screen.height * ratio),
    availableStorageBytes,
    totalStorageBytes,
    batteryLevel: batteryLevel ?? null,
    preferredLanguage: locale?.languageTag ?? null,
    timeZone: calendar?.timeZone ?? null,
  };
}

export async function configureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Promise.all([
    ['articles', 'Articles'],
    ['final_scores', 'Final scores'],
    ['game_reminders', 'Game reminders'],
    ['announcements', 'Announcements'],
  ].map(([id, name]) => Notifications.setNotificationChannelAsync(id, {
    name,
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'default',
    enableVibrate: true,
  })));
}

type RegistrationResult =
  | { registered: true; device: RegisteredDevice }
  | { registered: false; reason: string };

let registrationQueue: Promise<unknown> = Promise.resolve();

async function performRegistration(nativeToken?: Notifications.DevicePushToken): Promise<RegistrationResult> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return { registered: false, reason: 'unsupported_platform' };
  await configureAndroidNotificationChannels();
  const installId = await getPushInstallId();
  const [permissions, preferences, device, environment] = await Promise.all([
    Notifications.getPermissionsAsync(),
    loadNotificationPreferences(),
    collectDeviceFacts(),
    apnsEnvironment(),
  ]);
  const authorization = notificationAuthorization(permissions);
  const appVersion = Constants.expoConfig?.version ?? '0.0.0';

  if (!canUsePush(authorization)) {
    // A user can revoke system permission after registering. Report that state,
    // but do not delete the installation row: permission can be re-enabled.
    await apiSend('patch', `/devices/${encodeURIComponent(installId)}`, {
      notificationAuthorization: authorization,
      appVersion,
      apnsEnvironment: environment,
      device,
    }).catch(() => null);
    return { registered: false, reason: authorization };
  }

  const token = nativeToken ?? await Notifications.getDevicePushTokenAsync();
  if (token.type !== Platform.OS || typeof token.data !== 'string' || !token.data) {
    return { registered: false, reason: 'native_token_unavailable' };
  }
  const provider = token.type === 'ios' ? 'apns' : 'fcm';
  const response = await apiSend<RegisteredDevice>('post', '/devices', {
    installId,
    platform: token.type,
    provider,
    pushToken: token.data,
    appVersion,
    notificationAuthorization: authorization,
    apnsEnvironment: environment,
    preferences,
    device,
  });
  await saveLocalNotificationPreferences(response.data.preferences);
  return { registered: true, device: response.data };
}

/** Serialize launch and token-rotation registration so a rotation cannot overwrite a newer token with an older one. */
export function registerPushDevice(nativeToken?: Notifications.DevicePushToken): Promise<RegistrationResult> {
  const work = registrationQueue.catch(() => undefined).then(() => performRegistration(nativeToken));
  registrationQueue = work.catch(() => undefined);
  return work;
}

/** Starts native registration, token rotation handling, and Android channels. Safe to call on every launch. */
export function initializePushNotifications(): () => void {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return () => {};
  void registerPushDevice().catch((error) => {
    console.warn('Push registration failed:', error instanceof Error ? error.message : error);
  });
  const subscription = Notifications.addPushTokenListener((token) => {
    void registerPushDevice(token).catch((error) => {
      console.warn('Push token rotation registration failed:', error instanceof Error ? error.message : error);
    });
  });
  return () => subscription.remove();
}

/** Update one or more topic preferences locally and on the website when the device is already registered. */
export async function updateNotificationPreferences(patch: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
  const next = { ...(await loadNotificationPreferences()), ...patch };
  await saveLocalNotificationPreferences(next);
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return next;
  const installId = await getPushInstallId();
  try {
    await apiSend('patch', `/devices/${encodeURIComponent(installId)}`, {
      preferences: patch,
      notificationAuthorization: notificationAuthorization(await Notifications.getPermissionsAsync()),
      appVersion: Constants.expoConfig?.version ?? '0.0.0',
      apnsEnvironment: await apnsEnvironment(),
      device: await collectDeviceFacts(),
    });
  } catch (error) {
    // The local choice remains authoritative until the next launch/registration refresh.
    console.warn('Could not sync notification preferences:', error instanceof Error ? error.message : error);
  }
  return next;
}

export async function currentNotificationAuthorization(): Promise<string> {
  return notificationAuthorization(await Notifications.getPermissionsAsync());
}

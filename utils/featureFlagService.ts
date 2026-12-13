import { apiGet } from '@/utils/apiClient';
import { DEFAULT_HEADSHOT_CROP, parseHeadshotCrop, type HeadshotCrop } from '@/utils/headshotCrop';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export interface EvaluatedFeatureFlag {
  enabled: boolean;
  description: string;
  last_updated: string;
}

export interface EvaluatedFeatureFlags {
  [key: string]: EvaluatedFeatureFlag;
}

const EXPO_TOKEN_STORAGE_KEY = '@expo_push_token';
const FEATURE_FLAGS_CACHE_KEY = '@app_config_cache';
const CACHE_DURATION = 5 * 60 * 1000;

let cachedToken: string | null = null;
let cachedConfig: { config: AppConfig; timestamp: number } | null = null;

export const getExpoToken = async (): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return null;
  }

  if (cachedToken) {
    return cachedToken;
  }

  try {
    const storedToken = await AsyncStorage.getItem(EXPO_TOKEN_STORAGE_KEY);
    if (storedToken) {
      cachedToken = storedToken;
      return storedToken;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Push notification permissions not granted');
      return null;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: '5083a26f-f6f1-4fef-a42c-67b97e94727b',
    });
    
    const token = tokenData.data;
    await AsyncStorage.setItem(EXPO_TOKEN_STORAGE_KEY, token);
    cachedToken = token;

    if (__DEV__) {
      console.log('\n' + '='.repeat(60));
      console.log('🔑 EXPO PUSH TOKEN GENERATED:');
      console.log(token);
      console.log('='.repeat(60) + '\n');
    }

    return token;
  } catch (error) {
    console.error('Error getting Expo push token:', error);
    return null;
  }
};

// App settings come from the website (Admin > Mobile App), served by GET /api/v1/config.
// Flags are global: every install gets the same values.
type ApiConfig = { flags: Record<string, boolean>; minimumVersion: string | null; links?: Record<string, string>; headshotCrop?: unknown };

/** More tab links, by key. An empty string hides the row. */
export type AppLinks = Record<string, string>;

export type AppConfig = { flags: EvaluatedFeatureFlags; minimumVersion: string | null; links: AppLinks; headshotCrop: HeadshotCrop };

// Shown until the website has been reached once (matches the website's defaults)
export const DEFAULT_LINKS: AppLinks = {
  website: 'https://www.gtlacrosse.com/',
  instagram: 'https://www.instagram.com/gtlacrosse/',
  twitter: 'https://twitter.com/GaTechLAX',
  youtube: 'https://www.youtube.com/@GTmenslacrosse',
  facebook: 'https://www.facebook.com/GeorgiaTechMensLacrosse/',
  teamEmail: 'gtmenslacrosse@gmail.com',
  developerEmail: 'george.software.llc@gmail.com',
};

// Used when the website cannot be reached and nothing is cached. The Game Information
// page stays off so the app shows its Maintenance message rather than an empty page.
const DEFAULT_FLAGS: Record<string, boolean> = {
  game_information: false,
  game_info_field_name: true,
  game_info_image: true,
  game_info_location: true,
  game_info_weather: true,
  game_info_streaming: true,
  student_officers: true,
};

const toEvaluated = (flags: Record<string, boolean>): EvaluatedFeatureFlags =>
  Object.fromEntries(Object.entries(flags).map(([key, enabled]) => [key, { enabled: !!enabled, description: '', last_updated: '' }]));

export const DEFAULT_APP_CONFIG: AppConfig = {
  flags: toEvaluated(DEFAULT_FLAGS), minimumVersion: null, links: DEFAULT_LINKS, headshotCrop: DEFAULT_HEADSHOT_CROP,
};

export const getAppConfig = async (forceRefresh: boolean = false): Promise<AppConfig> => {
  if (!forceRefresh && cachedConfig && Date.now() - cachedConfig.timestamp < CACHE_DURATION) {
    return cachedConfig.config;
  }

  let stored: { config: AppConfig; timestamp: number } | null = null;
  try {
    const raw = await AsyncStorage.getItem(FEATURE_FLAGS_CACHE_KEY);
    stored = raw ? JSON.parse(raw) : null;
    if (stored && !stored.config?.links) stored = null; // cache written by an older app version
    if (stored) stored.config.headshotCrop = parseHeadshotCrop(stored.config.headshotCrop); // added in 1.2.0
  } catch (error) {
    console.error('Error reading cached app config:', error);
  }
  if (!forceRefresh && stored && Date.now() - stored.timestamp < CACHE_DURATION) {
    cachedConfig = stored;
    return stored.config;
  }

  try {
    const { data } = await apiGet<ApiConfig>('/config');
    const config: AppConfig = {
      flags: toEvaluated({ ...DEFAULT_FLAGS, ...(data?.flags ?? {}) }),
      minimumVersion: data?.minimumVersion || null,
      links: { ...DEFAULT_LINKS, ...(data?.links ?? {}) },
      headshotCrop: parseHeadshotCrop(data?.headshotCrop),
    };
    cachedConfig = { config, timestamp: Date.now() };
    await AsyncStorage.setItem(FEATURE_FLAGS_CACHE_KEY, JSON.stringify(cachedConfig)).catch(() => {});
    return config;
  } catch (error) {
    console.error('Error fetching app config:', error);
    // Keep the last known settings rather than switching features back to defaults
    return stored?.config ?? cachedConfig?.config ?? DEFAULT_APP_CONFIG;
  }
};

export const getFeatureFlags = async (forceRefresh: boolean = false): Promise<EvaluatedFeatureFlags> =>
  (await getAppConfig(forceRefresh)).flags;

/** True when `current` (e.g. "1.1.4") is older than `minimum` (e.g. "1.1.5"). Unparseable values never block. */
export const isVersionBelow = (current: string | null | undefined, minimum: string | null | undefined): boolean => {
  const parse = (v: string | null | undefined) => (v && /^\d+(\.\d+){0,2}$/.test(v.trim()) ? v.trim().split('.').map(Number) : null);
  const c = parse(current);
  const m = parse(minimum);
  if (!c || !m) return false;
  for (let i = 0; i < 3; i++) {
    const diff = (c[i] ?? 0) - (m[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
};

export const clearFeatureFlagsCache = async (): Promise<void> => {
  cachedConfig = null;
  try {
    await AsyncStorage.removeItem(FEATURE_FLAGS_CACHE_KEY);
  } catch (error) {
    console.error('Error clearing feature flags cache:', error);
  }
};

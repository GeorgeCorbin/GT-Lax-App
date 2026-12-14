import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { AppState, Image, StyleSheet, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from "expo-router";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { 
  fetchLatestArticles, 
  saveArticlesToFile, 
  loadArticlesFromFile, 
  mergeArticles,
  debugArticleDates,
  normalizeArticleDates,
  diagnoseAndFixDateIssues,
  MergeArticlesResult
} from '@/utils/articleUtils';
import localFeatureFlags from '@/local_feature_flags';
import { getAppConfig, isVersionBelow, AppConfig, AppLinks, DEFAULT_LINKS, EvaluatedFeatureFlags } from '@/utils/featureFlagService';
import { DEFAULT_HEADSHOT_CROP, type HeadshotCrop } from '@/utils/headshotCrop';
import Constants from 'expo-constants';
import UpdateRequired from '@/components/UpdateRequired';
import { apiGet } from '@/utils/apiClient';
import { refreshAboutPages } from '@/utils/aboutContent';
import { initializePushNotifications } from '@/utils/pushNotifications';
import { openInitialNotificationResponse, openNotificationResponse } from '@/utils/notificationDeepLinks';
import { trackNotificationOpen } from '@/utils/analytics';
import {
  ApiGame,
  ApiPlayer,
  Game,
  Player,
  Ranking,
  mapApiGame,
  mapApiPlayer,
} from '@/utils/apiMappers';

type Article = {
  id: number;
  slug?: string;
  content?: string;
  title: string;
  date: string;
  imageUrl: string;
  imageAuthor: string;
  contentUrl: string;
};

type GameInfo = {
  id: string;
  location: string;
  fieldImage: string;
  fieldName: string;
  latitude: number;
  longitude: number;
  conference?: string;
  region?: string;
  coverageText: string;
  coverageLink?: string;
};

type AppDataContextType = {
  schedule: Game[];
  roster: Player[];
  articles: Article[];
  loading: boolean;
  fetchScheduleForSeason: (season: string) => Promise<void>;
  fetchArticles: (forceRefresh?: boolean) => Promise<void>;
  fetchRoster?: () => Promise<void>;
  rankings: Ranking[];
  loadingRankings: boolean;
  /** How player headshots are cropped, set in Admin > Mobile App > Headshot Crop on the website. */
  headshotCrop: HeadshotCrop;
  featureFlags: EvaluatedFeatureFlags;
  loadingFeatureFlags: boolean;
  refreshFeatureFlags: () => Promise<void>;
  links: AppLinks;
};

const AppDataContext = createContext<AppDataContextType>({
  schedule: [],
  roster: [],
  articles: [],
  loading: true,
  fetchScheduleForSeason: async () => {},
  fetchArticles: async () => {},
  fetchRoster: async () => {},
  rankings: [],
  loadingRankings: true,
  headshotCrop: DEFAULT_HEADSHOT_CROP,
  featureFlags: {},
  loadingFeatureFlags: true,
  refreshFeatureFlags: async () => {},
  links: DEFAULT_LINKS,
});

const getLocalImageUri = async (url: string) => {
  // Use the full URL as the cache key so new URLs download fresh files instead of reusing
  // old cached filenames (e.g., when the hosted headshot URL changes but the filename stays the same).
  const filename = encodeURIComponent(url);
  const localUri = `${FileSystem.documentDirectory}${filename}`;
  const fileInfo = await FileSystem.getInfoAsync(localUri);

  if (!fileInfo.exists) {
    await FileSystem.downloadAsync(url, localUri);
  }

  return localUri;
};

// Push notifications are no longer sent from the app. Each device used to compare its cached
// articles and notify every user itself; sending will move to the website (server-side).

export const AppDataProvider = ({ children }: { children: React.ReactNode }) => {
  const [schedule, setSchedule] = useState<Game[]>([]);
  const [roster, setRoster] = useState<Player[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [rankings, setRankings] = useState<Ranking[]>([]);
  const [loadingRankings, setLoadingRankings] = useState(true);
  const [headshotCrop, setHeadshotCrop] = useState<HeadshotCrop>(DEFAULT_HEADSHOT_CROP);
  const [featureFlags, setFeatureFlags] = useState<EvaluatedFeatureFlags>({});
  const [minimumVersion, setMinimumVersion] = useState<string | null>(null);
  const [links, setLinks] = useState<AppLinks>(DEFAULT_LINKS);
  const [loadingFeatureFlags, setLoadingFeatureFlags] = useState(true);

  const router = useRouter();

  const applyConfig = useCallback((config: AppConfig) => {
    setFeatureFlags(config.flags);
    setMinimumVersion(config.minimumVersion);
    setLinks(config.links);
    setHeadshotCrop(config.headshotCrop);
  }, []);

  const refreshFeatureFlags = useCallback(async () => {
    setLoadingFeatureFlags(true);
    try {
      applyConfig(await getAppConfig(true));
    } catch (error) {
      console.error('Error fetching feature flags:', error);
    } finally {
      setLoadingFeatureFlags(false);
    }
  }, [applyConfig]);

  const fetchScheduleForSeason = async (season: string) => {
    setLoading(true);
    try {
      const { data } = await apiGet<ApiGame[]>('/schedule', { season });
      setSchedule(data.map(mapApiGame));
    } catch (err) {
      console.error('Error fetching schedule:', err);
      setSchedule([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchArticles = useCallback(async (forceRefresh = false) => {
    try {
      // Run diagnostics and fix any date issues
      console.log('Running article date diagnostics...');
      const hadDateIssues = await diagnoseAndFixDateIssues();
      if (hadDateIssues) {
        console.log('Fixed date issues found during diagnostics');
      }
      
      // Then normalize any stored articles with incorrect dates
      await normalizeArticleDates();
      
      if (forceRefresh) {
        // Fetch fresh data from RSS feed
        const feed = await fetchLatestArticles();
        const existingArticles = await loadArticlesFromFile();
        const mergeResult = mergeArticles(existingArticles, feed.articles, feed.hiddenSlugs);
        
        if (localFeatureFlags.disable_article_logs.enabled) {
          // Debug date sorting before saving
          console.log('Debug dates (after merge):');
          debugArticleDates(mergeResult.mergedArticles);
        }
        
        await saveArticlesToFile(mergeResult.mergedArticles);
        setArticles(mergeResult.mergedArticles);
      } else {
        // Try to load from local file first
        const localArticles = await loadArticlesFromFile();
        
        if (localFeatureFlags.disable_article_logs.enabled) {
          // Debug local articles dates
          console.log('Debug dates (local articles):');
          debugArticleDates(localArticles);
        }
        
        if (localArticles.length > 0) {
          setArticles(localArticles);
          
          // Fetch new articles in the background
          const feed = await fetchLatestArticles();
          const mergeResult = mergeArticles(localArticles, feed.articles, feed.hiddenSlugs);
          
          if (localFeatureFlags.disable_article_logs.enabled) {
            // Debug date sorting after merge
            console.log('Debug dates (after merge with new articles):');
            debugArticleDates(mergeResult.mergedArticles);
          }
          
          
          await saveArticlesToFile(mergeResult.mergedArticles);
          setArticles(mergeResult.mergedArticles);
        } else {
          // If no local data, fetch from RSS
          const { articles: newArticles } = await fetchLatestArticles();
          
          if (localFeatureFlags.disable_article_logs.enabled) {
            // Debug date sorting for new articles
            console.log('Debug dates (new articles only):');
            debugArticleDates(newArticles);
          }
          
          await saveArticlesToFile(newArticles);
          setArticles(newArticles);
        }
      }
      console.log('Fetched articles');
    } catch (error) {
      console.error('Error fetching articles:', error);
    }
  }, []);
  

  const fetchRoster = useCallback(async () => {
    try {
      const { data } = await apiGet<ApiPlayer[]>('/roster');
      // Only players with a jersey number are listed
      const basePlayers = data.filter((p) => p.number !== null && p.number !== undefined).map(mapApiPlayer);

      const combinedRoster = await Promise.all(
        basePlayers.map(async (player) => ({
          ...player,
          // Players without a photo keep an empty imageUrl and show the bundled filler image
          imageUrl: player.imageUrl ? await getLocalImageUri(player.imageUrl).catch(() => player.imageUrl) : '',
        }))
      );

      setRoster(combinedRoster);

      // Prefetch all images in the background
      const imagePromises = combinedRoster.filter((player) => player.imageUrl).map((player) => Image.prefetch(player.imageUrl));
      Promise.all(imagePromises);

    } catch (error) {
      console.error('Error fetching roster:', error);
    }
  }, []); // Empty dependency array ensures stability  

  useEffect(() => {
    const checkNotificationPermissions = async () => {
      const hasCompletedSetup = await AsyncStorage.getItem("hasCompletedNotificationSetup");

      if (!hasCompletedSetup) {
        router.replace("/RequestNotificationScreen");
      }
    };

    // Rankings are paused: nothing maintains them on the server, so none are fetched or shown.
    const fetchRankings = async () => {
      setRankings([]);
      setLoadingRankings(false);
    };

    const fetchAllData = async () => {
      try {
        // --- Fetch Roster
        await fetchRoster();
        
        // --- Fetch Articles
        // await fetchArticles();

        // --- Fetch Rankings
        fetchRankings();

        // Prefetch all images in the background
      //   const imagePromises = combinedRoster.map((player) => Image.prefetch(player.imageUrl));
      //   Promise.all(imagePromises);
      } catch (err) {
        console.error('Error fetching data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAllData(); 
    // Save the More tab's about pages on the device, so they open offline even on first visit
    refreshAboutPages().catch(() => {});

    // Register native push tokens and handle notification taps. Registration itself is
    // permission-aware: existing users who already granted permission are migrated silently,
    // while undetermined users are left alone until the onboarding screen asks.
    checkNotificationPermissions();
    const stopPushRegistration = initializePushNotifications();

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    // Listen for notification interactions
    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const type = response.notification.request.content.data?.type;
      trackNotificationOpen(typeof type === 'string' ? type : 'other');
      openNotificationResponse(response, router);
    });
    openInitialNotificationResponse(router);

    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      console.log('Notification received:', notification);
    });

    return () => {
      subscription.remove();
      responseSubscription.remove();
    };
  }, [router]);

  useEffect(() => {
    refreshFeatureFlags();
  }, [refreshFeatureFlags]);

  // Settings are fetched on every launch. When the app comes back to the foreground they are
  // re-checked, but only fetched again once the five-minute cache has expired.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') getAppConfig().then(applyConfig).catch(() => {});
    });
    return () => sub.remove();
  }, [applyConfig]);

  // Set in Admin > Mobile App on the website; older versions must update first. Shown on top of
  // the app rather than instead of it, so navigation (notification taps, redirects) stays mounted.
  const updateRequired = isVersionBelow(Constants.expoConfig?.version, minimumVersion);

  return (
    <AppDataContext.Provider value={{
      schedule,
      roster,
      articles,
      loading,
      fetchScheduleForSeason,
      fetchArticles,
      fetchRoster,
      rankings,
      loadingRankings,
      headshotCrop,
      featureFlags,
      loadingFeatureFlags,
      refreshFeatureFlags,
      links,
    }}>
      {children}
      {updateRequired && (
        <View style={StyleSheet.absoluteFill}>
          <UpdateRequired />
        </View>
      )}
    </AppDataContext.Provider>
  );
};

export const useAppData = () => useContext(AppDataContext);
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import AnalyticsTracker from '@/components/AnalyticsTracker';
import Colors from '@/constants/Colors';
import { AppDataProvider } from '@/context/AppDataProvider';
import { NotificationSetupContext } from '@/context/NotificationSetupContext';

export {} from 'expo-router';

// export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  // initialRouteName: '(tabs)',
  // initialRouteName: 'NotificationInfoScreen',
// };

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    // SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    SpaceMono: require('../assets/fonts/Roboto/Roboto-Regular.ttf'),
    ...FontAwesome.font,
  });

  const [hasCompletedNotificationSetup, setHasCompletedNotificationSetup] = useState<boolean | null>(null);

  useEffect(() => {
    const initializeApp = async () => {
      try {
        const hasCompletedNotificationSetup = await AsyncStorage.getItem('hasCompletedNotificationSetup');

        // Set initial route
        setHasCompletedNotificationSetup(!!hasCompletedNotificationSetup);
      } catch (err) {
        console.error('Error during app initialization:', err);
        setHasCompletedNotificationSetup(true); // Default to main route on error
      }
    };

    initializeApp();
  }, []);

  const completeNotificationSetup = useCallback(async () => {
    await AsyncStorage.setItem('hasCompletedNotificationSetup', 'true');
    setHasCompletedNotificationSetup(true);
  }, []);

  const notificationSetupActions = useMemo(
    () => ({ completeNotificationSetup }),
    [completeNotificationSetup]
  );

  useEffect(() => {
    if (loaded && hasCompletedNotificationSetup !== null) {
      // Wait for layout to render before hiding splash screen
      const timer = setTimeout(() => {
        SplashScreen.hideAsync();
      }, 300); // Small delay to ensure smooth transition
      return () => clearTimeout(timer);
    }
  }, [loaded, hasCompletedNotificationSetup]);

  if (!loaded || hasCompletedNotificationSetup === null) {
    return null; // Wait for fonts and notification setup state
  }

  return (
    <NotificationSetupContext.Provider value={notificationSetupActions}>
      <AppDataProvider>
        <RootLayoutNav hasCompletedNotificationSetup={hasCompletedNotificationSetup} />
      </AppDataProvider>
    </NotificationSetupContext.Provider>
  );
}

function RootLayoutNav({ hasCompletedNotificationSetup }: { hasCompletedNotificationSetup: boolean }) {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'light' ? DarkTheme : DefaultTheme}>
      <AnalyticsTracker />
      <Stack>
      {/* Initial Notification Flow Screens */}
      <Stack.Protected guard={!hasCompletedNotificationSetup} redirectTo="(tabs)">
        <Stack.Screen
          name="RequestNotificationScreen"
          options={{
            title: '',
            headerShown: false,
            headerStyle: { backgroundColor: Colors.background },
            headerTintColor: Colors.textSecondary,
          }}
        />
      </Stack.Protected>

      {/* Main Tabs and Other Screens */}
      <Stack.Protected guard={hasCompletedNotificationSetup} redirectTo="RequestNotificationScreen">
      <Stack.Screen
          name="(tabs)" 
          options={{
            title: 'Back',
            headerShown: false,
            headerStyle: { backgroundColor: '#2f3553' },
            // headerTintColor: '#dac368',
            headerTintColor: Colors.textSecondary
          }}
        />
      <Stack.Screen 
          name="more" 
          options={{ 
            title: '',
            headerShown: true,
            headerStyle: { backgroundColor: Colors.background },
            headerShadowVisible: false,
            headerTintColor: Colors.textSecondary }} />
      <Stack.Screen 
          name="roster" 
          options={{ 
            title: '',
            headerShown: true,
            headerStyle: { backgroundColor: Colors.background },
            headerShadowVisible: false,
            headerTintColor: Colors.textSecondary }} />
      <Stack.Screen 
          name="schedule" 
          options={{ 
            title: 'Game Information',
            headerShown: true,
            headerStyle: { backgroundColor: Colors.background },
            headerShadowVisible: false,
            headerTintColor: Colors.textSecondary }} />
      <Stack.Screen 
          name="news" 
          options={{ 
            title: '',
            headerShown: true,
            headerStyle: { backgroundColor: Colors.background },
            headerShadowVisible: false,
            headerTintColor: Colors.textSecondary }} />
      
      {/* <Stack.Screen name="modal" options={{ presentation: 'modal' }} /> */}
      {/* <Stack.Screen 
          name="screens" 
          options={{
            title: 'Back',
            headerShown: false,
            headerStyle: { backgroundColor: '#2f3553' },
            headerTintColor: '#dac368',
          }}
        /> */}
      </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
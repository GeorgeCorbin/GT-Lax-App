import { useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { initializeAnalytics, trackContentView, trackScreenView } from '@/utils/analytics';
import { analyticsContentForPath, analyticsScreenForPath } from '@/utils/analyticsRoutes';

/** Central navigation/lifecycle analytics. Detail screens are reduced to safe public identifiers. */
export default function AnalyticsTracker() {
  const pathname = usePathname();
  const params = useGlobalSearchParams<Record<string, string | string[] | undefined>>();
  const screen = analyticsScreenForPath(pathname);
  const content = analyticsContentForPath(pathname, params);
  const contentType = content?.targetType;
  const contentId = content?.targetId;

  useEffect(() => {
    initializeAnalytics();
  }, []);

  useEffect(() => {
    trackScreenView(screen);
  }, [screen]);

  useEffect(() => {
    if (contentType && contentId) trackContentView(contentType, contentId);
  }, [contentType, contentId]);

  return null;
}

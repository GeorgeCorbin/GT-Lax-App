import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiGet } from '@/utils/apiClient';
import { htmlToMarkdown } from '@/utils/apiMappers';

type ApiAboutSection = { id: string; name: string; html: string | null };

// The More tab's about pages are edited on the website (Admin > Mobile App > About Pages).
// The last copy received is kept on the device, so a page still opens offline or when the
// website can't be reached. All pages are fetched on launch so the copy exists before the
// first visit.
export const ABOUT_SECTIONS = ['team-history', 'league-info', 'team-success'] as const;
export type AboutSection = (typeof ABOUT_SECTIONS)[number];

const cacheKey = (section: string) => `@about_page:${section}`;

/** The last copy received from the website, or null if there is none yet. */
export const getCachedAboutMarkdown = async (section: AboutSection): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(cacheKey(section));
  } catch {
    return null;
  }
};

/**
 * Fetches a page from the website and saves it on the device. If the website can't be reached,
 * returns the saved copy instead (null when there is none).
 */
export const fetchAboutMarkdown = async (section: AboutSection): Promise<string | null> => {
  try {
    const { data } = await apiGet<ApiAboutSection[]>('/about', { section });
    const markdown = htmlToMarkdown(data?.[0]?.html);
    await AsyncStorage.setItem(cacheKey(section), markdown).catch(() => {});
    return markdown;
  } catch (error) {
    console.warn(`About page ${section} not available from the website, using the saved copy:`, error);
    return getCachedAboutMarkdown(section);
  }
};

/** Refreshes the saved copy of every about page. Called on launch; failures keep the old copies. */
export const refreshAboutPages = async (): Promise<void> => {
  await Promise.all(ABOUT_SECTIONS.map((section) => fetchAboutMarkdown(section)));
};

import axios from 'axios';
import { apiGet } from '@/utils/apiClient';
import { htmlToMarkdown } from '@/utils/apiMappers';

type ApiAboutSection = { id: string; name: string; html: string | null };

// The More tab's about pages are edited on the website (Admin > Mobile App > About Pages).
// Until a page exists there, the copy that used to live on Firebase hosting is shown.
export const fetchAboutMarkdown = async (section: string, legacyUrl: string): Promise<string> => {
  try {
    const { data } = await apiGet<ApiAboutSection[]>('/about', { section });
    const markdown = htmlToMarkdown(data?.[0]?.html);
    if (markdown) return markdown;
  } catch (error) {
    console.warn(`About page ${section} not available from the website, using the old copy:`, error);
  }
  const response = await axios.get(legacyUrl);
  return String(response.data ?? '');
};

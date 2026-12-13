import { useEffect, useState } from 'react';
import { fetchAboutMarkdown, getCachedAboutMarkdown, type AboutSection } from '@/utils/aboutContent';

/** Placeholder shown when a page has never been loaded and the website can't be reached. */
export const ABOUT_UNAVAILABLE_TEXT = 'This page is not available right now. Check your connection and try again.';

/**
 * An about page's markdown: the saved copy right away, then the latest from the website.
 * Returns the placeholder text only when neither exists.
 */
export function useAboutMarkdown(section: AboutSection): string {
  const [markdown, setMarkdown] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await getCachedAboutMarkdown(section);
      if (!cancelled && cached) setMarkdown(cached);
      const latest = await fetchAboutMarkdown(section);
      if (cancelled) return;
      setMarkdown(latest || cached || ABOUT_UNAVAILABLE_TEXT);
    })();
    return () => {
      cancelled = true;
    };
  }, [section]);

  return markdown;
}

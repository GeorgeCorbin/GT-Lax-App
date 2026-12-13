import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockApiGet = jest.fn<(...args: unknown[]) => Promise<unknown>>();
jest.mock('@/utils/apiClient', () => ({ apiGet: (...args: unknown[]) => mockApiGet(...args), resolveAssetUrl: (u: string | null) => u }));
jest.mock('expo-file-system/legacy', () => ({}));

import { fetchLatestArticles, mergeArticles, type Article } from '../articleUtils';

// Recent dates so nothing is dropped as "too old"
const year = new Date().getFullYear();
const article = (slug: string, date: string): Article => ({
  id: slug.length, slug, title: `Story ${slug}`, date, imageUrl: '', imageAuthor: '', contentUrl: `https://gtlacrosse.com/news/${slug}`,
});
const apiArticle = (slug: string, publishedAt: string) => ({
  id: slug, slug, title: `Story ${slug}`, publishedAt, publishedAtPrecision: 'date', featuredImageUrl: null, photoCredit: null,
  canonicalUrl: `https://gtlacrosse.com/news/${slug}`, type: 'news', tags: [], body: null,
});

beforeEach(() => {
  mockApiGet.mockReset();
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('articles hidden on the website', () => {
  it('drops hidden articles from the saved copy, including ones older than the feed', () => {
    const saved = [article('new', `Mar 3, ${year}`), article('old-hidden', `Jan 2, ${year}`), article('old', `Jan 1, ${year}`)];
    const feed = [article('new', `Mar 3, ${year}`)];
    const { mergedArticles } = mergeArticles(saved, feed, ['old-hidden']);
    expect(mergedArticles.map((a) => a.slug)).toEqual(['new', 'old']);
  });

  it('never treats a hidden article as new', () => {
    const saved = [article('a', `Mar 1, ${year}`)];
    const feed = [article('hidden', `Mar 5, ${year}`), article('b', `Mar 4, ${year}`), article('a', `Mar 1, ${year}`)];
    const { mergedArticles, newArticlesFound } = mergeArticles(saved, feed, ['hidden']);
    expect(newArticlesFound.map((a) => a.slug)).toEqual(['b']);
    expect(mergedArticles.map((a) => a.slug)).toEqual(['b', 'a']);
  });

  it('reads hiddenSlugs from the feed and leaves those articles out', async () => {
    mockApiGet.mockResolvedValue({
      success: true,
      data: [apiArticle('shown', `${year}-03-02`), apiArticle('hidden', `${year}-03-01`)],
      hiddenSlugs: ['hidden', 7],
    });
    const feed = await fetchLatestArticles();
    expect(feed.articles.map((a) => a.slug)).toEqual(['shown']);
    expect(feed.hiddenSlugs).toEqual(['hidden']);
  });

  it('works with a website that does not send hiddenSlugs yet', async () => {
    mockApiGet.mockResolvedValue({ success: true, data: [apiArticle('shown', `${year}-03-02`)] });
    expect(await fetchLatestArticles()).toEqual({ articles: [expect.objectContaining({ slug: 'shown' })], hiddenSlugs: [] });
  });

  it('returns an empty feed when the website cannot be reached', async () => {
    mockApiGet.mockRejectedValue(new Error('offline'));
    expect(await fetchLatestArticles()).toEqual({ articles: [], hiddenSlugs: [] });
  });
});

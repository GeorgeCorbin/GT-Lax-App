import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null)),
    setItem: jest.fn(async (k: string, v: string) => {
      mockStore.set(k, v);
    }),
  },
}));
const mockApiGet = jest.fn<(...args: unknown[]) => Promise<unknown>>();
jest.mock('@/utils/apiClient', () => ({ apiGet: (...args: unknown[]) => mockApiGet(...args), resolveAssetUrl: (u: string) => u }));

import { ABOUT_SECTIONS, fetchAboutMarkdown, getCachedAboutMarkdown, refreshAboutPages } from '../aboutContent';

const page = (html: string) => ({ success: true, data: [{ id: 'x', name: 'X', html }] });

beforeEach(() => {
  mockStore.clear();
  mockApiGet.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('about pages', () => {
  it('saves the page from the website and returns it', async () => {
    mockApiGet.mockResolvedValue(page('<p>Founded in 1990.</p>'));
    expect(await fetchAboutMarkdown('team-history')).toBe('Founded in 1990.');
    expect(mockApiGet).toHaveBeenCalledWith('/about', { section: 'team-history' });
    expect(await getCachedAboutMarkdown('team-history')).toBe('Founded in 1990.');
  });

  it('falls back to the saved copy when the website cannot be reached', async () => {
    mockApiGet.mockResolvedValueOnce(page('<p>Old copy</p>'));
    await fetchAboutMarkdown('league-info');
    mockApiGet.mockRejectedValueOnce(new Error('offline'));
    expect(await fetchAboutMarkdown('league-info')).toBe('Old copy');
  });

  it('returns null with no saved copy and no connection', async () => {
    mockApiGet.mockRejectedValue(new Error('offline'));
    expect(await fetchAboutMarkdown('team-success')).toBeNull();
    expect(await getCachedAboutMarkdown('team-success')).toBeNull();
  });

  it('never uses the old Firebase copy', async () => {
    mockApiGet.mockRejectedValue(new Error('offline'));
    await fetchAboutMarkdown('team-success');
    expect(mockApiGet.mock.calls.every(([path]) => path === '/about')).toBe(true);
  });

  it('refreshes every page on launch, keeping old copies for ones that fail', async () => {
    mockStore.set('@about_page:team-success', 'Saved success');
    mockApiGet.mockImplementation(async (_path, params) => {
      const { section } = params as { section: string };
      if (section === 'team-success') throw new Error('timeout');
      return page(`<p>${section} text</p>`);
    });
    await refreshAboutPages();
    expect(mockApiGet).toHaveBeenCalledTimes(ABOUT_SECTIONS.length);
    expect(await getCachedAboutMarkdown('team-history')).toBe('team-history text');
    expect(await getCachedAboutMarkdown('league-info')).toBe('league-info text');
    expect(await getCachedAboutMarkdown('team-success')).toBe('Saved success');
  });
});

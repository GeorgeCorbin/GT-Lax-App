import axios from 'axios';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import localFeatureFlags from '@/local_feature_flags';
import { apiGet, resolveAssetUrl } from '@/utils/apiClient';
import { ApiArticle, decodeEntities, formatArticleDate, htmlToMarkdown } from '@/utils/apiMappers';

// Define a type for remove auto articles
type RemoveAutoArticle = {
  title: string;
  date: string;
};

export type Article = {
  id: number;
  slug?: string;
  title: string;
  date: string;
  imageUrl: string;
  imageAuthor: string;
  contentUrl: string;
  content?: string; // Optional content field for local storage
};

// Helper function to convert date string to timestamp for sorting
export const getDateTimestamp = (dateStr: string): number => {
  const normalizedDateStr = dateStr.trim();
  
  try {
    const standardFormat = normalizedDateStr.match(/([A-Za-z]+)\.?\s+(\d+),\s+(\d+)/);
    if (standardFormat) {
      const [_, month, day, year] = standardFormat;
      const monthMap: { [key: string]: number } = {
        'Jan': 0, 'January': 0,
        'Feb': 1, 'February': 1,
        'Mar': 2, 'March': 2,
        'Apr': 3, 'April': 3,
        'May': 4, 
        'Jun': 5, 'June': 5,
        'Jul': 6, 'July': 6,
        'Aug': 7, 'August': 7,
        'Sep': 8, 'Sept': 8, 'September': 8,
        'Oct': 9, 'October': 9,
        'Nov': 10, 'November': 10,
        'Dec': 11, 'December': 11
      };
      
      const normalizedMonth = month.replace(/\.$/, '');
      const monthIndex = monthMap[normalizedMonth];
      const dayNum = parseInt(day, 10);
      const yearNum = parseInt(year, 10);
      
      // Validate date components
      if (monthIndex === undefined || isNaN(dayNum) || isNaN(yearNum)) {
        return new Date().getTime();
      }
      
      // Check bounds for year (reasonable range for articles)
      if (yearNum < 2000 || yearNum > 2100) {
        return new Date().getTime();
      }
      
      // Check bounds for day (1-31)
      if (dayNum < 1 || dayNum > 31) {
        return new Date().getTime();
      }
      
      try {
        // Create date with bounds checking
        const safeDate = new Date(yearNum, monthIndex, Math.min(dayNum, 31));
        
        // Verify the date is valid
        if (safeDate.getMonth() === monthIndex && 
            safeDate.getFullYear() === yearNum && 
            safeDate.getDate() <= dayNum) {
          return safeDate.getTime();
        }
      } catch (e) {
        // Fall through to return current date
      }
    }
    
    // Fallback to current date
    return new Date().getTime();
  } catch (e) {
    return new Date().getTime();
  }
};

// Helper function to check if an article is older than 2 years
const isArticleTooOld = (dateStr: string): boolean => {
  try {
    // Use our improved date parsing function
    const timestamp = getDateTimestamp(dateStr);
    if (timestamp === 0) {
      console.error('Could not parse date for age check:', dateStr);
      return false;
    }
    
    const articleDate = new Date(timestamp);
    const twoYearsAgo = new Date();
    twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
    
    return articleDate < twoYearsAgo;
  } catch (error) {
    console.error('Error checking article age:', error);
    return false; // Default to keeping the article if there's an error
  }
};

// Helper function to check if an article is a commitment or transfer announcement
const isCommitmentOrTransferArticle = (title: string): boolean => {
  const lowerTitle = title.toLowerCase();
  return lowerTitle.includes('commits to georgia tech') || 
         lowerTitle.includes('commit to georgia tech') ||
         lowerTitle.includes('transfers to georgia tech') ||
         lowerTitle.includes('transfer to georgia tech');
};

// Helper function to generate a unique ID for an article
const generateArticleId = (title: string, date: string): number => {
  // Create a string combining title and date
  const combined = `${title}-${date}`;
  // Create a hash of the string
  let hash = 0;
  for (let i = 0; i < combined.length; i++) {
    const char = combined.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  // Make sure the hash is positive
  return Math.abs(hash);
};

// Function to fetch articles to auto-remove from Firebase
export const fetchRemoveAutoArticles = async (): Promise<RemoveAutoArticle[]> => {
  if (Platform.OS === 'web') {
    return [];
  }

  try {
    console.log('Fetching auto-remove article list from Firebase...');
    const response = await axios.get('https://gt-lax-app.web.app/remove_auto_article.json');
    
    if (response.data && Array.isArray(response.data)) {
      // Validate that each item has the required fields
      const validArticles = response.data.filter(item => {
        if (!item.title || !item.date) {
          console.error('Invalid remove-auto article format, missing title or date:', JSON.stringify(item));
          return false;
        }
        return true;
      });
      
      console.log(`Fetched ${validArticles.length} valid articles to auto-remove:`);
      validArticles.forEach(article => {
        console.log(`- Title: "${article.title}", Date: "${article.date}"`);
      });
      
      return validArticles;
    } else {
      console.error('Invalid response format for auto-remove articles:', typeof response.data);
      return [];
    }
  } catch (error) {
    console.error('Error fetching auto-remove articles:', error);
    return [];
  }
};

// Helper function to check if an article should be auto-removed
const shouldAutoRemoveArticle = (article: Article, removeList: RemoveAutoArticle[]): boolean => {
  if (!removeList || removeList.length === 0) {
    return false;
  }
  
  // Normalize article date for comparison (remove any extra spaces or commas)
  const normalizedArticleDate = article.date.replace(/\s+/g, ' ').trim();
  const normalizedArticleTitle = article.title.trim();
  
  return removeList.some(removeItem => {
    // Check title first - must be an exact match (after trimming)
    const titleMatch = normalizedArticleTitle === removeItem.title.trim();
    
    if (!titleMatch) {
      return false;
    }
    
    // Then try several date matching strategies
    
    // 1. Direct string match
    if (normalizedArticleDate === removeItem.date.trim()) {
      console.log(`Found exact date match for "${article.title}": ${article.date}`);
      return true;
    }
    
    // 2. Normalized format match (convert both to timestamps and compare)
    try {
      const articleTimestamp = getDateTimestamp(article.date);
      const removeItemTimestamp = getDateTimestamp(removeItem.date);
      
      // If both timestamps are valid, compare them
      if (articleTimestamp > 0 && removeItemTimestamp > 0) {
        // Create Date objects to compare just the date portion (ignoring time)
        const articleDate = new Date(articleTimestamp);
        const removeDate = new Date(removeItemTimestamp);
        
        // Set time components to 0 for proper date comparison
        articleDate.setHours(0, 0, 0, 0);
        removeDate.setHours(0, 0, 0, 0);
        
        if (articleDate.getTime() === removeDate.getTime()) {
          console.log(`Found date timestamp match for "${article.title}": ${article.date} ≈ ${removeItem.date}`);
          return true;
        }
      }
    } catch (e) {
      console.error(`Error comparing dates for auto-removal of "${article.title}":`, e);
    }
    
    return false;
  });
};

/**
 * Identity of an article across fetches. Website articles are matched by slug, so a change of
 * canonical URL never makes a cached article look new. Entries cached by app versions that read
 * the old RSS feed have no slug.
 */
export const articleKey = (a: Pick<Article, 'slug' | 'contentUrl'>): string => (a.slug ? `slug:${a.slug}` : `url:${a.contentUrl}`);

// Articles cached before the move to the website API (no slug) are dropped instead of merged,
// otherwise every article would appear twice after updating.
const isWebsiteArticle = (a: Article): boolean => !!a.slug;

const mapApiArticle = (a: ApiArticle): Article => {
  const title = decodeEntities(a.title);
  const date = formatArticleDate(a.publishedAt, a.publishedAtPrecision);
  return {
    id: generateArticleId(title, date),
    slug: a.slug,
    title,
    date,
    // Empty when there is no cover; the image components show the bundled logo instead
    imageUrl: resolveAssetUrl(a.featuredImageUrl) || '',
    imageAuthor: a.photoCredit || '',
    contentUrl: a.canonicalUrl,
    content: a.body ? htmlToMarkdown(a.body) : undefined,
  };
};

// Articles from the mobile API; the API already returns them newest first
const fetchArticlesFromApi = async (removeAutoArticles: RemoveAutoArticle[]): Promise<Article[]> => {
  const { data } = await apiGet<ApiArticle[]>('/articles', { limit: 50, excludeType: 'commitment' });
  return data
    .filter(a => a.type !== 'commitment' && !a.tags?.includes('commitment'))
    .map(mapApiArticle)
    .filter(article => !isCommitmentOrTransferArticle(article.title))
    .filter(article => !shouldAutoRemoveArticle(article, removeAutoArticles))
    .sort((a, b) => getDateTimestamp(b.date) - getDateTimestamp(a.date));
};

export const fetchLatestArticles = async (removeAutoArticles: RemoveAutoArticle[] = []): Promise<Article[]> => {
  try {
    // If no remove list was provided, fetch it
    if (removeAutoArticles.length === 0) {
      removeAutoArticles = await fetchRemoveAutoArticles();
    }
    const articles = await fetchArticlesFromApi(removeAutoArticles);
    console.log('Articles fetched from mobile API:', articles.length);
    return articles;
  } catch (error) {
    console.error('Error fetching articles:', error);
    return [];
  }
};

export const saveArticlesToFile = async (articles: Article[]): Promise<void> => {
  if (Platform.OS === 'web') {
    return;
  }

  try {
    const articlesJson = JSON.stringify(articles, null, 2);
    const filePath = `${FileSystem.documentDirectory}articles.json`;
    await FileSystem.writeAsStringAsync(filePath, articlesJson);
  } catch (error) {
    console.error('Error saving articles:', error);
  }
};

export const loadArticlesFromFile = async (): Promise<Article[]> => {
  if (Platform.OS === 'web') {
    return [];
  }

  try {
    const filePath = `${FileSystem.documentDirectory}articles.json`;
    const fileInfo = await FileSystem.getInfoAsync(filePath);
    
    if (!fileInfo.exists) {
      return [];
    }

    const articlesJson = await FileSystem.readAsStringAsync(filePath);
    return JSON.parse(articlesJson);
  } catch (error) {
    console.error('Error loading articles:', error);
    return [];
  }
};

// Updated interface to return both merged articles and new articles found
export interface MergeArticlesResult {
  mergedArticles: Article[];
  newArticlesFound: Article[];
}

export const mergeArticles = (existingArticles: Article[], newArticles: Article[], removeAutoArticles: RemoveAutoArticle[] = []): MergeArticlesResult => {
  console.log(`Using auto-remove list with ${removeAutoArticles.length} articles in mergeArticles`);
  if (removeAutoArticles.length > 0) {
    console.log('Articles to remove:', JSON.stringify(removeAutoArticles));
  }
  
  // Filter out articles older than 2 years from existing articles
  const filteredExistingArticles = existingArticles
    .filter(isWebsiteArticle)
    .filter(article => !isArticleTooOld(article.date))
    .filter(article => !isCommitmentOrTransferArticle(article.title))
    .filter(article => {
      const shouldRemove = shouldAutoRemoveArticle(article, removeAutoArticles);
      if (shouldRemove) {
        console.log(`Removing article from existing: "${article.title}" (${article.date})`);
      }
      return !shouldRemove;
    });
  
  // Detect new articles before any filtering
  const newArticlesFound = detectNewArticles(filteredExistingArticles, newArticles, removeAutoArticles);
  
  // Create a map of existing articles by slug for quick lookup
  const existingMap = new Map(filteredExistingArticles.map(article => [articleKey(article), article]));
  
  // Merge new articles with existing ones
  const mergedArticles = newArticles
    .filter(article => !isCommitmentOrTransferArticle(article.title))
    .filter(article => {
      const shouldRemove = shouldAutoRemoveArticle(article, removeAutoArticles);
      if (shouldRemove) {
        console.log(`Removing article from new: "${article.title}" (${article.date})`);
      }
      return !shouldRemove;
    })
    .map(newArticle => {
      const existingArticle = existingMap.get(articleKey(newArticle));
      
      if (existingArticle) {
        // If article exists, preserve its content if new article doesn't have it
        return {
          ...newArticle,
          content: newArticle.content || existingArticle.content
        };
      }
      
      return newArticle;
    });

  // Add any existing articles that aren't in the new feed (and aren't too old)
  const oldestNewTs = newArticles.length > 0
    ? Math.min(...newArticles.map(a => getDateTimestamp(a.date)))
    : 0;
  filteredExistingArticles.forEach(existingArticle => {
    const existsInNew = newArticles.some(newArticle => articleKey(newArticle) === articleKey(existingArticle));
    if (existsInNew) {
      return;
    }
    const exTs = getDateTimestamp(existingArticle.date);
    // If this cached article is within the timeframe of the current feed
    // (i.e., date >= oldest current RSS article), and it's not in the new feed,
    // drop it (assume it was removed from the source). Otherwise, keep it.
    if (oldestNewTs > 0 && exTs >= oldestNewTs) {
      return;
    }
    mergedArticles.push(existingArticle);
  });

  if (localFeatureFlags.disable_article_logs.enabled) {
    console.log('Before sorting, article dates:', mergedArticles.map(a => ({ title: a.title.substring(0, 20), date: a.date })));
  }
  // Sort merged articles by date (newest first) with error handling
  const sortedArticles = mergedArticles.sort((a, b) => {
    try {
      const timestampA = getDateTimestamp(a.date);
      const timestampB = getDateTimestamp(b.date);

      // Debug any potential sorting issues
      if (isNaN(timestampA) || isNaN(timestampB)) {
        console.error(`Invalid timestamp(s) during sorting: Article A: "${a.title}" (${a.date}) = ${timestampA}, Article B: "${b.title}" (${b.date}) = ${timestampB}`);
        // Default to preserving original order if we can't determine
        return 0;
      }

      return timestampB - timestampA;
    } catch (error) {
      console.error(`Error during article sorting between "${a.title}" and "${b.title}":`, error);
      // Default to preserving original order if there's an error
      return 0;
    }
  });

  if (localFeatureFlags.disable_article_logs.enabled) {
    console.log('After sorting, article dates:', sortedArticles.map(a => ({ title: a.title.substring(0, 20), date: a.date })));
  }

  return {
    mergedArticles: sortedArticles,
    newArticlesFound: newArticlesFound
  };
};

// Add this debug function after mergeArticles function
export const debugArticleDates = (articles: Article[]): void => {
  console.log('====== DEBUGGING ARTICLE DATES ======');
  console.log(`Total articles: ${articles.length}`);
  
  if (articles.length === 0) {
    console.log('No articles to analyze');
    console.log('====== END DEBUG ======');
    return;
  }
  
    // Original sort order
    console.log('\nArticles in their original order:');
    articles.forEach((article, index) => {
      console.log(`${index + 1}. "${article.title}" - Date: ${article.date}`);
    });

  // Sort using our custom getDateTimestamp function
  const customSorted = [...articles].sort((a, b) => {
    try {
      const timestampA = getDateTimestamp(a.date);
      const timestampB = getDateTimestamp(b.date);
      return timestampB - timestampA; // newest first
    } catch (error) {
      console.error(`Error sorting articles: "${a.title}" (${a.date}) vs "${b.title}" (${b.date}):`, error);
      return 0;
    }
  });
  
  console.log('\nArticles sorted by date (newest first):');
  customSorted.forEach((article, index) => {
    try {
      const timestamp = getDateTimestamp(article.date);
      const date = new Date(timestamp);
      console.log(`${index + 1}. "${article.title}" - Date: ${article.date} -> Timestamp: ${timestamp}`);
    } catch (error) {
      console.error(`Error processing article: "${article.title}" (${article.date}):`, error);
    }
  });
  
  // Look for potential problematic dates
  console.log('\nChecking for potentially problematic dates:');
  let problemCount = 0;
  
  articles.forEach(article => {
    const dateStr = article.date;
    
    // Check standard format
    const standardFormat = dateStr.match(/^([A-Za-z]+)\.?\s+(\d+),\s+(\d+)$/);
    if (!standardFormat) {
      console.error(`❌ Invalid date format: "${dateStr}" in article "${article.title}"`);
      problemCount++;
      return;
    }
    
    const [_, month, day, year] = standardFormat;
    const normalizedMonth = month.replace(/\.$/, ''); // Remove trailing period if present
    
    const monthMap: { [key: string]: number } = {
      'Jan': 0, 'January': 0,
      'Feb': 1, 'February': 1,
      'Mar': 2, 'March': 2,
      'Apr': 3, 'April': 3,
      'May': 4, 
      'Jun': 5, 'June': 5,
      'Jul': 6, 'July': 6,
      'Aug': 7, 'August': 7,
      'Sep': 8, 'Sept': 8, 'September': 8,
      'Oct': 9, 'October': 9,
      'Nov': 10, 'November': 10,
      'Dec': 11, 'December': 11
    };
    
    if (!monthMap.hasOwnProperty(normalizedMonth)) {
      console.error(`❌ Unknown month: "${normalizedMonth}" in date "${dateStr}" for article "${article.title}"`);
      problemCount++;
    }
  });
  
  if (problemCount === 0) {
    console.log('✓ All dates appear to be in the correct format');
  } else {
    console.log(`❌ Found ${problemCount} problematic dates`);
  }
  
  console.log('====== END DEBUG ======');
};

// Add this function after debugArticleDates
export const normalizeArticleDates = async (): Promise<void> => {
  console.log('Normalizing article dates in stored articles');
  
  try {
    // Load existing articles
    const articles = await loadArticlesFromFile();
    
    if (!articles || articles.length === 0) {
      console.log('No articles found to normalize');
      return;
    }
    
    console.log(`Found ${articles.length} articles to check`);
    
    // Map of article IDs to normalize
    const articlesToFix: { [id: number]: string } = {};
    
    // Check each article date and identify articles needing normalization
    articles.forEach(article => {
      const { id, title, date } = article;
      
      // Skip articles with empty dates
      if (!date || date.trim() === '') {
        console.error(`Article "${title}" (ID: ${id}) has empty date, skipping normalization`);
        return;
      }
      
      // Check if the date needs normalization
      let needsFixing = false;
      
      // Check for standard format "MMM D, YYYY"
      if (!/^[A-Za-z]{3}\s+\d{1,2},\s+\d{4}$/.test(date.trim())) {
        console.log(`Article "${title}" (ID: ${id}) has non-standard date format: "${date}"`);
        needsFixing = true;
      }
      
      if (needsFixing) {
        try {
          // Try to parse the date and format it correctly
          const timestamp = getDateTimestamp(date);
          if (timestamp > 0) {
            // Use direct formatting for consistency
            const normalizedDate = new Date(timestamp);
            const year = normalizedDate.getFullYear();
            const day = normalizedDate.getDate();
            const monthIndex = normalizedDate.getMonth();
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const newDate = `${months[monthIndex]} ${day}, ${year}`;
            
            articlesToFix[id] = newDate;
            console.log(`Will normalize date: "${date}" -> "${newDate}" for article "${title}"`);
          } else {
            console.error(`Could not parse date "${date}" for article "${title}", using current date`);
            // Use current date as fallback
            const today = new Date();
            const year = today.getFullYear();
            const day = today.getDate();
            const monthIndex = today.getMonth();
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            articlesToFix[id] = `${months[monthIndex]} ${day}, ${year}`;
          }
        } catch (e) {
          console.error(`Error normalizing date for article "${title}":`, e);
          // Use current date as fallback
          const today = new Date();
          const year = today.getFullYear();
          const day = today.getDate();
          const monthIndex = today.getMonth();
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          articlesToFix[id] = `${months[monthIndex]} ${day}, ${year}`;
        }
      }
    });
    
    // Apply fixes if needed
    const fixCount = Object.keys(articlesToFix).length;
    if (fixCount > 0) {
      console.log(`Fixing dates for ${fixCount} articles`);
      
      // Update articles with normalized dates
      const updatedArticles = articles.map(article => {
        if (articlesToFix[article.id]) {
          return {
            ...article,
            date: articlesToFix[article.id]
          };
        }
        return article;
      });
      
      // Save updated articles
      await saveArticlesToFile(updatedArticles);
      console.log(`Successfully normalized ${fixCount} article dates`);
      
      // Debug final result
      if (localFeatureFlags.disable_article_logs.enabled) {
        debugArticleDates(updatedArticles);
      }
    } else {
      console.log('All article dates are in the correct format');
    }
  } catch (error) {
    console.error('Error normalizing article dates:', error);
  }
};

// Add after the debugArticleDates function
export const diagnoseAndFixDateIssues = async (): Promise<boolean> => {
  console.log('Running diagnostic check for date parsing issues');
  
  try {
    // Load articles
    const articles = await loadArticlesFromFile();
    
    if (!articles || articles.length === 0) {
      console.log('No articles to diagnose');
      return false;
    }
    
    if (localFeatureFlags.disable_article_logs.enabled) {
      console.log(`Checking ${articles.length} articles for date issues`);
    }
    
    let hasIssues = false;
    let fixedArticles = [...articles];
    
    // Test each article's date parsing
    articles.forEach((article, index) => {
      try {
        const { id, title, date } = article;
        if (localFeatureFlags.disable_article_logs.enabled) {
          console.log(`Testing article ${index + 1}/${articles.length}: "${title}" (${date})`);
        }
        
        // Skip empty dates
        if (!date || date.trim() === '') {
          console.error(`Article has empty date: "${title}" (ID: ${id})`);
          hasIssues = true;
          
          // Fix: Set current date
          const today = new Date();
          const year = today.getFullYear();
          const day = today.getDate();
          const monthIndex = today.getMonth();
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          fixedArticles[index] = {
            ...article,
            date: `${months[monthIndex]} ${day}, ${year}`
          };
          return;
        }
        
        // Try parsing with our function
        try {
          const timestamp = getDateTimestamp(date);
          
          if (timestamp === 0 || isNaN(timestamp)) {
            console.error(`Failed to parse date "${date}" for article "${title}" (ID: ${id})`);
            hasIssues = true;
            
            // Fix: Set current date
            const today = new Date();
            const year = today.getFullYear();
            const day = today.getDate();
            const monthIndex = today.getMonth();
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            fixedArticles[index] = {
              ...article,
              date: `${months[monthIndex]} ${day}, ${year}`
            };
          } else {
            // Validate format
            if (!/^[A-Za-z]{3}\s+\d{1,2},\s+\d{4}$/.test(date.trim())) {
              console.warn(`Article "${title}" has non-standard date format: "${date}"`);
              hasIssues = true;
              
              // Fix: Normalize to standard format
              const parsedDate = new Date(timestamp);
              const year = parsedDate.getFullYear();
              const day = parsedDate.getDate();
              const monthIndex = parsedDate.getMonth();
              const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
              fixedArticles[index] = {
                ...article,
                date: `${months[monthIndex]} ${day}, ${year}`
              };
            }
          }
        } catch (error) {
          console.error(`Error testing date "${date}" for article "${title}":`, error);
          hasIssues = true;
          
          // Fix: Set current date
          const today = new Date();
          const year = today.getFullYear();
          const day = today.getDate();
          const monthIndex = today.getMonth();
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          fixedArticles[index] = {
            ...article,
            date: `${months[monthIndex]} ${day}, ${year}`
          };
        }
      } catch (error) {
        console.error(`Unexpected error diagnosing article:`, error);
        hasIssues = true;
      }
    });
    
    if (hasIssues) {
      console.log('Date issues detected, saving fixed articles');
      await saveArticlesToFile(fixedArticles);
      return true;
    } else {
      console.log('No date issues detected');
      return false;
    }
    
  } catch (error) {
    console.error('Error in diagnoseAndFixDateIssues:', error);
    return false;
  }
};

// Notification options for new articles
const NOTIFICATION_TITLES = [
  "🏆 Georgia Tech Lacrosse News!",
  "🥍 Breaking: New GT Lax Update!",
  "⚡ Fresh GT Lacrosse Content!",
  "🔥 Georgia Tech Lax Alert!",
  "📰 Latest from the Yellow Jackets!",
  "🎯 GT Lacrosse Update!",
  "⭐ Georgia Tech News Flash!",
  "🚨 New Buzz from Tech Lacrosse!",
  "📢 Yellow Jacket Headlines!",
  "💪 Fresh GT Lax News!"
];

// Variable to track the last used notification title index on the client side
let lastUsedTitleIndex = -1;

// Function to get random notification title (ensuring it's different from last used)
export const getRandomNotificationTitle = (): string => {
  let randomTitleIndex;
  do {
    randomTitleIndex = Math.floor(Math.random() * NOTIFICATION_TITLES.length);
  } while (randomTitleIndex === lastUsedTitleIndex && NOTIFICATION_TITLES.length > 1);
  
  lastUsedTitleIndex = randomTitleIndex;
  return NOTIFICATION_TITLES[randomTitleIndex];
};

/**
 * Function to detect new articles by comparing existing and new article arrays.
 * 
 * This function applies the same filtering logic as mergeArticles to ensure that
 * only "notification-worthy" articles are detected as new. This prevents notifications
 * for commitment articles, transfer announcements, and articles in the auto-remove list.
 * 
 * @param existingArticles - Previously stored articles (should already be filtered)
 * @param newArticles - Fresh articles from RSS feed (unfiltered)
 * @param removeAutoArticles - List of articles to automatically remove/skip
 * @returns Array of newly detected articles that should trigger notifications
 */
export const detectNewArticles = (existingArticles: Article[], newArticles: Article[], removeAutoArticles: RemoveAutoArticle[] = []): Article[] => {
  if (!existingArticles || existingArticles.length === 0) {
    // If no existing articles, don't consider any as "new" to avoid spam on first install
    return [];
  }
  
  // Create a map of existing articles by slug for quick lookup
  const existingMap = new Map(existingArticles.filter(isWebsiteArticle).map(article => [articleKey(article), article]));
  if (existingMap.size === 0) {
    // Only articles cached from the old RSS feed: treat this as a first install, nothing is new
    return [];
  }
  
  // Filter new articles to exclude commitment/transfer articles and other types that should be skipped
  // This ensures we only detect "worthy" articles as new, not ones we would filter out anyway
  const filteredNewArticles = newArticles
    .filter(article => !isCommitmentOrTransferArticle(article.title))
    .filter(article => {
      const shouldRemove = shouldAutoRemoveArticle(article, removeAutoArticles);
      if (shouldRemove) {
        console.log(`Filtering out auto-remove article during detection: "${article.title}" (${article.date})`);
      }
      return !shouldRemove;
    });
  
  // Find articles in filteredNewArticles that don't exist in existingArticles
  const newlyFoundArticles = filteredNewArticles.filter(newArticle => {
    return !existingMap.has(articleKey(newArticle));
  });
  
  console.log(`Detected ${newlyFoundArticles.length} new articles (after filtering out commitments/transfers/auto-remove)`);
  newlyFoundArticles.forEach(article => {
    console.log(`New article: "${article.title}" (${article.date})`);
  });
  
  return newlyFoundArticles;
};
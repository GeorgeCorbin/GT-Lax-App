import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking, Alert, ActivityIndicator } from 'react-native';
import Markdown from 'react-native-markdown-display';
import Colors from '@/constants/Colors'; // Ensure this path is correct
import { useLocalSearchParams, router } from 'expo-router';
import styles from '../../constants/styles/news'; // Updated path for styles
import { apiGet, resolveAssetUrl } from '@/utils/apiClient';
import { useAppData } from '@/context/AppDataProvider';
import { ApiArticle, formatArticleDate, htmlToMarkdown } from '@/utils/apiMappers';
import { ArticleDetailImage } from '@/components/ArticleImage';
import { trackExternalLink } from '@/utils/analytics';

interface Article {
  id: number;
  title: string;
  date: string;
  imageUrl: string;
  imageAuthor: string;
  contentUrl: string;
  contentAuthor?: string;
}

// Handle link press events
const handleLinkPress = (url: string) => {
  console.log('Link pressed:', url);
  
  // Check if it's a roster/bio link
  if (url.includes('/roster/') || url.includes('/bios/')) {
    console.log('Detected player link:', url);
    
    // Extract player slug from the URL
    let playerSlug;
    const rosterMatch = url.match(/\/roster\/([^/]+)/);
    const biosMatch = url.match(/\/bios\/([^/?]+)/);
    
    if (rosterMatch && rosterMatch[1]) {
      playerSlug = rosterMatch[1];
    } else if (biosMatch && biosMatch[1]) {
      // For bio URLs like "belli_andrew_foxk", extract the player name parts
      const nameParts = biosMatch[1].split('_');
      
      if (nameParts.length >= 2) {
        // Check if it's in format "lastname_firstname" (like "belli_andrew")
        // Rearrange to "firstname-lastname" for matching with our player data
        playerSlug = `${nameParts[1]}-${nameParts[0]}`;
        console.log('Formatted bio URL slug:', playerSlug);
      } else {
        // Fallback to just using the first part
        playerSlug = nameParts[0];
      }
    }
    
    if (playerSlug) {
      console.log('Extracted player slug:', playerSlug);
      
      // Navigate to player profile
      console.log('Navigating to:', `/roster/${playerSlug}`);
      
      router.push({
        pathname: "/roster/[playerSlug]" as any,
        params: { playerSlug }
      });
      
      return false; // Prevent default handling
    } else {
      console.log('Failed to extract player slug from URL:', url);
    }
  }
  
  // For external links, open in browser
  console.log('Opening external link in browser:', url);
  trackExternalLink(url, 'website');
  Linking.canOpenURL(url).then(supported => {
    if (supported) {
      Linking.openURL(url);
    } else {
      console.error("Can't open URL:", url);
      Alert.alert("Error", "Can't open this URL: " + url);
    }
  });
  return false; // Prevent default handling
};

// Custom styling for article content
const markdownStyles = StyleSheet.create({
  body: {
    fontSize: 18,
    lineHeight: 24,
    color: Colors.textSecondary,
    padding: 12,
  },
  paragraph: {
    marginVertical: 12,
    lineHeight: 24,
  },
  strong: {
    fontSize: 18,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  link: {
    color: Colors.techGold,
    textDecorationLine: 'underline',
  },
  heading1: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  heading2: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  heading3: {
    fontSize: 20,
    fontWeight: 'bold',
    color: Colors.techMediumGold,
    marginBottom: 8,
  },
  listItem: {
    fontSize: 16,
    marginBottom: 6,
  },
});

const Articles = () => {
  const searchParams = useLocalSearchParams();
  const param = (key: string): string => {
    const value = searchParams[key];
    return Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '');
  };
  const slug = param('slug');
  const contentUrlParam = param('contentUrl');
  const { articles } = useAppData();
  const cachedArticle = useMemo(
    () => articles.find((a) => (slug && a.slug === slug) || (contentUrlParam && a.contentUrl === contentUrlParam)),
    [articles, slug, contentUrlParam]
  );
  const [meta, setMeta] = useState({
    title: param('title') || cachedArticle?.title || '',
    date: param('date') || cachedArticle?.date || '',
    imageUrl: param('imageUrl') || cachedArticle?.imageUrl || '',
    imageAuthor: param('imageAuthor') || cachedArticle?.imageAuthor || '',
    contentUrl: contentUrlParam || cachedArticle?.contentUrl || '',
  });
  const [markdownContent, setMarkdownContent] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [debugInfo, setDebugInfo] = useState('');

  const showContent = (content: string) => {
    const paragraphs = content.split('\n\n').filter(p => p.trim().length > 0);
    setDebugInfo(`Paragraphs: ${paragraphs.length}`);
    setMarkdownContent(content);
    setIsLoading(false);
  };

  // Show the copy saved with the article list right away (works offline and on weak signal),
  // then fetch the latest version in the background and swap it in if it changed. A push
  // notification can open this screen with only `slug`, so the refresh also owns metadata.
  useEffect(() => {
    let cancelled = false;

    const cachedContent = cachedArticle?.content?.trim() ?? '';
    if (cachedContent) {
      showContent(cachedContent);
    } else {
      setIsLoading(true);
    }

    const refreshContent = async () => {
      let latestContent = '';
      if (slug) {
        try {
          const { data } = await apiGet<ApiArticle>(`/articles/${encodeURIComponent(slug)}`);
          latestContent = htmlToMarkdown(data.body).trim();
          if (!cancelled) {
            setMeta({
              title: data.title,
              date: formatArticleDate(data.publishedAt, data.publishedAtPrecision),
              imageUrl: resolveAssetUrl(data.featuredImageUrl) ?? '',
              imageAuthor: data.photoCredit ?? '',
              contentUrl: data.canonicalUrl,
            });
          }
        } catch (apiError) {
          console.warn('Mobile API article failed, keeping cached content:', apiError);
        }
      }
      if (cancelled) return;

      if (latestContent) {
        if (latestContent !== cachedContent) showContent(latestContent);
      } else if (!cachedContent) {
        showContent(meta.title ? `Georgia Tech Lacrosse welcomes ${meta.title}! More details coming soon.` : 'Article details are unavailable right now.');
      }
    };

    refreshContent();
    return () => {
      cancelled = true;
    };
    // Re-run only when a different article is opened; a list refresh shouldn't reset the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentUrlParam, slug]);
  
  return (
    <ScrollView style={styles.container}>
      <ArticleDetailImage
        uri={meta.imageUrl}
        style={styles.detailImage}
      />
      {!!meta.imageAuthor && <Text style={styles.imageAuthor}>Photo by: {meta.imageAuthor}</Text>}
      <Text style={styles.detailTitle}>{meta.title}</Text>
      <Text style={styles.detailDate}>{meta.date}</Text>
      
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.loadingWheel} style={{marginVertical: 20}} />
          <Text style={styles.loadingText}>Loading content...</Text>
        </View>
      ) : (
        <View>
          <Markdown 
            style={markdownStyles}
            onLinkPress={handleLinkPress}
          >
            {markdownContent}
          </Markdown>
        </View>
      )}
      
      <Text style={{ marginBottom: 20 }}></Text>
    </ScrollView>
  );
}

export default Articles;

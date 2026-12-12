import React, { useCallback, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image, ImageErrorEventData, ImageLoadEventData } from 'expo-image';
import Colors from '@/constants/Colors';
import { ImageFitDecision, decideDetailFit, decideImageFit, detailFrameRatio } from '@/utils/imageCrop';

const blurhash =
  '|rF?hV%2WCj[ayj[a|j[az_NaeWBj@ayfRayfQfQM{M|azj[azf6fQfQfQIpWXofj[ayj[j[fQayWCoeoeaya}j[ayfQa{oLj?j[WVj[ayayj[fQoff7azayj[ayj[j[ayofayayayj[fQj[ayayj[ayfjj[j[ayjuayj[';

interface LoadedSize {
  uri: string;
  width: number;
  height: number;
}

/** Tracks the natural size of the current image, ignoring sizes from a previous URI. */
function useLoadedSize(uri: string, onLoad?: (event: ImageLoadEventData) => void) {
  const [loaded, setLoaded] = useState<LoadedSize | null>(null);
  const handleLoad = useCallback(
    (event: ImageLoadEventData) => {
      const { width, height } = event.source;
      setLoaded({ uri, width, height });
      onLoad?.(event);
    },
    [uri, onLoad],
  );
  const size = loaded && loaded.uri === uri ? loaded : null;
  return { width: size?.width, height: size?.height, handleLoad };
}

interface ArticleImageProps {
  uri: string;
  /** Frame style (size, radius, margins). The image fills it. */
  style?: StyleProp<ViewStyle>;
  onLoad?: (event: ImageLoadEventData) => void;
  onError?: (event: ImageErrorEventData) => void;
}

interface FramedImageProps extends ArticleImageProps {
  fit: ImageFitDecision;
  handleLoad: (event: ImageLoadEventData) => void;
}

// Articles without a cover (or whose image fails to load) show the GT logo instead
const FALLBACK_LOGO = require('../assets/images/GeorgiaTechIcon.png');
// Cover URL older app versions stored for articles without one; it no longer exists
const isMissingCover = (uri: string) => !uri || uri.includes('gt-lax-app.web.app/assets/default-article.jpg');

function FramedImage({ uri, style, onError, fit, handleLoad }: FramedImageProps) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  if (isMissingCover(uri) || failedUri === uri) {
    return (
      <View style={[styles.frame, styles.backdrop, styles.fallbackFrame, style]}>
        <Image source={FALLBACK_LOGO} style={styles.fallbackLogo} contentFit="contain" />
      </View>
    );
  }
  return (
    <View style={[styles.frame, fit.showBackdrop && styles.backdrop, style]}>
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit={fit.contentFit}
        contentPosition={fit.contentPosition}
        transition={200}
        placeholder={blurhash}
        cachePolicy="memory-disk"
        onLoad={handleLoad}
        onError={(event) => {
          setFailedUri(uri);
          onError?.(event);
        }}
      />
    </View>
  );
}

/**
 * News list image. The frame is fixed at the card ratio (set by the caller's style);
 * the crop is chosen from the image's real size once it loads.
 */
export function ArticleCardImage({ frameRatio, ...props }: ArticleImageProps & { frameRatio: number }) {
  const { width, height, handleLoad } = useLoadedSize(props.uri, props.onLoad);
  return <FramedImage {...props} fit={decideImageFit(width, height, frameRatio)} handleLoad={handleLoad} />;
}

/**
 * Article detail image. Shown at its natural ratio (uncropped), capped for very tall images.
 * Uses 16:9 until the size is known.
 */
export function ArticleDetailImage(props: ArticleImageProps) {
  const { width, height, handleLoad } = useLoadedSize(props.uri, props.onLoad);
  return (
    <FramedImage
      {...props}
      style={[props.style, { aspectRatio: detailFrameRatio(width, height) }]}
      fit={decideDetailFit(width, height)}
      handleLoad={handleLoad}
    />
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
  },
  // Solid bars around letterboxed images (portrait photos, panoramas)
  backdrop: {
    backgroundColor: Colors.navy,
  },
  fallbackFrame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackLogo: {
    width: '40%',
    height: '60%',
  },
});

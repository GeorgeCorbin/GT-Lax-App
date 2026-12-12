import type { ImageContentFit, ImageContentPosition } from 'expo-image';

/** News cards always use this frame shape, matching the website's 16/9 cards. */
export const CARD_ASPECT_RATIO = 16 / 9;

/** Tallest frame the article detail image may use (width / height). Taller images are letterboxed. */
export const DETAIL_MIN_ASPECT_RATIO = 4 / 5;

/** Up to this fraction lost, a crop is treated as "nothing lost". */
export const NEGLIGIBLE_LOSS = 0.03;

/**
 * Above this fraction lost in either dimension, a card shows the whole image (letterboxed)
 * instead of cropping. 0.45 keeps anything from about square to about 3.2:1 cropped;
 * only portrait photos and very wide panoramas are letterboxed.
 */
export const EXTREME_LOSS = 0.45;

export interface ImageFitDecision {
  contentFit: ImageContentFit;
  contentPosition: ImageContentPosition;
  /** True when the image does not fill the frame and the frame's backdrop shows around it. */
  showBackdrop: boolean;
}

const isValidSize = (width?: number | null, height?: number | null): width is number =>
  typeof width === 'number' &&
  typeof height === 'number' &&
  Number.isFinite(width) &&
  Number.isFinite(height) &&
  width > 0 &&
  height > 0;

/**
 * Fraction of the image hidden when it is cover-cropped into a frame of `frameRatio`.
 * Returns 0 for invalid input.
 */
export function cropLoss(imageWidth: number, imageHeight: number, frameRatio: number): number {
  if (!isValidSize(imageWidth, imageHeight) || !(frameRatio > 0)) return 0;
  const imageRatio = imageWidth / imageHeight;
  return 1 - Math.min(imageRatio, frameRatio) / Math.max(imageRatio, frameRatio);
}

/**
 * Decide how to fit an image into a fixed-ratio card frame.
 * - Unknown size (not loaded yet): top-anchored cover, the website's card behavior.
 * - Negligible crop: centered cover.
 * - Taller than the frame: cover anchored to the top, so heads, helmets and graphic titles stay in.
 * - Wider than the frame: centered cover.
 * - Extreme crop (portrait photos, panoramas): show the whole image over the backdrop.
 */
export function decideImageFit(
  imageWidth: number | null | undefined,
  imageHeight: number | null | undefined,
  frameRatio: number = CARD_ASPECT_RATIO,
): ImageFitDecision {
  if (!isValidSize(imageWidth, imageHeight)) {
    return { contentFit: 'cover', contentPosition: 'top', showBackdrop: false };
  }

  const loss = cropLoss(imageWidth, imageHeight as number, frameRatio);

  if (loss <= NEGLIGIBLE_LOSS) {
    return { contentFit: 'cover', contentPosition: 'center', showBackdrop: false };
  }

  if (loss > EXTREME_LOSS) {
    return { contentFit: 'contain', contentPosition: 'center', showBackdrop: true };
  }

  const isTallerThanFrame = imageWidth / (imageHeight as number) < frameRatio;
  return {
    contentFit: 'cover',
    contentPosition: isTallerThanFrame ? 'top' : 'center',
    showBackdrop: false,
  };
}

/**
 * Frame ratio for the article detail image: the image's natural ratio so nothing is cropped,
 * capped so very tall images don't push the headline off screen.
 * Falls back to the card ratio until the image size is known.
 */
export function detailFrameRatio(
  imageWidth: number | null | undefined,
  imageHeight: number | null | undefined,
): number {
  if (!isValidSize(imageWidth, imageHeight)) return CARD_ASPECT_RATIO;
  return Math.max(imageWidth / (imageHeight as number), DETAIL_MIN_ASPECT_RATIO);
}

/** The detail image is never cropped; only images taller than the cap are letterboxed. */
export function decideDetailFit(
  imageWidth: number | null | undefined,
  imageHeight: number | null | undefined,
): ImageFitDecision {
  if (!isValidSize(imageWidth, imageHeight)) {
    return { contentFit: 'cover', contentPosition: 'top', showBackdrop: false };
  }
  const isCapped = imageWidth / (imageHeight as number) < DETAIL_MIN_ASPECT_RATIO;
  return { contentFit: 'contain', contentPosition: 'center', showBackdrop: isCapped };
}

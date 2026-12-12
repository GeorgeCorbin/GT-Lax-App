import { describe, expect, it } from '@jest/globals';
import {
  CARD_ASPECT_RATIO,
  DETAIL_MIN_ASPECT_RATIO,
  cropLoss,
  decideDetailFit,
  decideImageFit,
  detailFrameRatio,
} from '../imageCrop';

describe('cropLoss', () => {
  it('is zero when the image matches the frame', () => {
    expect(cropLoss(1600, 900, CARD_ASPECT_RATIO)).toBeCloseTo(0);
  });

  it('measures vertical loss for a taller image', () => {
    // 1.25:1 into 16:9 keeps 1.25 / 1.778 ≈ 70% of the height
    expect(cropLoss(1250, 1000, CARD_ASPECT_RATIO)).toBeCloseTo(0.297, 2);
  });

  it('measures horizontal loss for a wider image', () => {
    expect(cropLoss(3200, 900, CARD_ASPECT_RATIO)).toBeCloseTo(0.5);
  });

  it('returns 0 for invalid sizes', () => {
    expect(cropLoss(0, 100, CARD_ASPECT_RATIO)).toBe(0);
    expect(cropLoss(NaN, 100, CARD_ASPECT_RATIO)).toBe(0);
  });
});

describe('decideImageFit', () => {
  it('defaults to top-anchored cover before the size is known', () => {
    expect(decideImageFit(undefined, undefined)).toEqual({
      contentFit: 'cover',
      contentPosition: 'top',
      showBackdrop: false,
    });
    expect(decideImageFit(0, 0).contentFit).toBe('cover');
  });

  it('uses centered cover for images that already fit', () => {
    expect(decideImageFit(1920, 1080)).toEqual({
      contentFit: 'cover',
      contentPosition: 'center',
      showBackdrop: false,
    });
  });

  it('crops tall images from the top', () => {
    // 1972 teammates, ~1.55:1, about 13% lost
    expect(decideImageFit(1550, 1000)).toEqual({ contentFit: 'cover', contentPosition: 'top', showBackdrop: false });
    // Hall of Fame, ~1.25:1, about 30% lost
    expect(decideImageFit(1250, 1000)).toEqual({ contentFit: 'cover', contentPosition: 'top', showBackdrop: false });
    // Square, about 44% lost
    expect(decideImageFit(1000, 1000).contentFit).toBe('cover');
  });

  it('crops moderately wide images from the center', () => {
    const decision = decideImageFit(2200, 1000);
    expect(decision.contentFit).toBe('cover');
    expect(decision.contentPosition).toBe('center');
  });

  it('letterboxes portrait photos and panoramas', () => {
    expect(decideImageFit(1080, 1920)).toEqual({ contentFit: 'contain', contentPosition: 'center', showBackdrop: true });
    expect(decideImageFit(4000, 1000).showBackdrop).toBe(true);
  });
});

describe('detail image', () => {
  it('falls back to 16:9 before the size is known', () => {
    expect(detailFrameRatio(null, null)).toBe(CARD_ASPECT_RATIO);
    expect(decideDetailFit(null, null).showBackdrop).toBe(false);
  });

  it('uses the natural ratio and never crops landscape images', () => {
    expect(detailFrameRatio(1250, 1000)).toBeCloseTo(1.25);
    expect(detailFrameRatio(3000, 1000)).toBeCloseTo(3);
    expect(decideDetailFit(1250, 1000)).toEqual({ contentFit: 'contain', contentPosition: 'center', showBackdrop: false });
  });

  it('caps very tall images and letterboxes them instead of cropping', () => {
    expect(detailFrameRatio(1080, 1920)).toBe(DETAIL_MIN_ASPECT_RATIO);
    expect(decideDetailFit(1080, 1920)).toEqual({ contentFit: 'contain', contentPosition: 'center', showBackdrop: true });
  });
});

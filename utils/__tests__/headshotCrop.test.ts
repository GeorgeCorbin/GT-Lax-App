import { describe, expect, it } from '@jest/globals';
import { cropImageLayout, DEFAULT_HEADSHOT_CROP, parseHeadshotCrop } from '../headshotCrop';

describe('parseHeadshotCrop', () => {
  it('keeps a valid crop from the website', () => {
    const crop = { grid: { x: 40, y: 25, zoom: 1.6 }, profile: { x: 55, y: 10, zoom: 1 } };
    expect(parseHeadshotCrop(crop)).toEqual(crop);
  });

  it('falls back to defaults per frame for missing or invalid values', () => {
    expect(parseHeadshotCrop(undefined)).toEqual(DEFAULT_HEADSHOT_CROP);
    expect(parseHeadshotCrop('x')).toEqual(DEFAULT_HEADSHOT_CROP);
    expect(parseHeadshotCrop({ grid: { x: 120, y: 50, zoom: 1 }, profile: { x: 10, y: 10, zoom: 2 } })).toEqual({
      grid: DEFAULT_HEADSHOT_CROP.grid,
      profile: { x: 10, y: 10, zoom: 2 },
    });
    expect(parseHeadshotCrop({ grid: { x: 50, y: 50, zoom: 5 } }).grid).toEqual(DEFAULT_HEADSHOT_CROP.grid);
    expect(parseHeadshotCrop({ grid: { x: '50', y: 50, zoom: 1 } }).grid).toEqual(DEFAULT_HEADSHOT_CROP.grid);
  });
});

describe('cropImageLayout', () => {
  it('fills the frame exactly at zoom 1, positioned like object-position', () => {
    expect(cropImageLayout({ x: 30, y: 70, zoom: 1 })).toEqual({
      style: { position: 'absolute', width: '100%', height: '100%', left: '0%', top: '0%' },
      contentPosition: { left: '30%', top: '70%' },
    });
  });

  it('enlarges by zoom and shifts by x/y (matches the website preview)', () => {
    // Website cropBox for a 100x100 frame at zoom 1.3, x 50, y 35: 130px at left -15px, top -10.5px
    const { style } = cropImageLayout({ x: 50, y: 35, zoom: 1.3 });
    expect(style.width).toBe('130%');
    expect(parseFloat(style.left)).toBeCloseTo(-15);
    expect(parseFloat(style.top)).toBeCloseTo(-10.5);
  });

  it('shows the right/bottom edge at 100/100', () => {
    const { style } = cropImageLayout({ x: 100, y: 100, zoom: 2 });
    expect(style).toMatchObject({ width: '200%', left: '-100%', top: '-100%' });
  });
});

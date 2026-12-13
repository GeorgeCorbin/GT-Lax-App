import type { ImageContentPosition } from 'expo-image';

/**
 * How player headshots are cropped, set on the website (Admin > Mobile App > Headshot Crop)
 * and sent in GET /api/v1/config as `headshotCrop`. The website's preview uses the same math
 * (gtlacrosse-website src/lib/headshotCrop.ts); keep the two in step.
 *
 * - The photo covers the frame, then is enlarged by `zoom` (1-2.5).
 * - `x`/`y` (0-100) pick which part stays in view, like CSS object-position: 50/50 is the center.
 */

export type CropSetting = { x: number; y: number; zoom: number };
export type HeadshotCrop = { grid: CropSetting; profile: CropSetting };

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.5;

/** Used until the website has been reached once; matches the website's defaults. */
export const DEFAULT_HEADSHOT_CROP: HeadshotCrop = {
  grid: { x: 50, y: 35, zoom: 1.3 },
  profile: { x: 50, y: 20, zoom: 1 },
};

const cleanSetting = (raw: unknown, fallback: CropSetting): CropSetting => {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const { x, y, zoom } = raw as Record<string, unknown>;
  const ok = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  return ok(x, 0, 100) && ok(y, 0, 100) && ok(zoom, MIN_ZOOM, MAX_ZOOM) ? { x, y, zoom } : { ...fallback };
};

/** The API's crop, with any missing or invalid frame replaced by its default. */
export const parseHeadshotCrop = (raw: unknown): HeadshotCrop => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    grid: cleanSetting(r.grid, DEFAULT_HEADSHOT_CROP.grid),
    profile: cleanSetting(r.profile, DEFAULT_HEADSHOT_CROP.profile),
  };
};

/**
 * Style and content position for the photo inside its frame. The photo element is the frame
 * enlarged by `zoom` (as percentages, so it works without knowing the frame size), shifted by
 * x/y, and filled with contentFit "cover" at the same x/y. This matches the website preview.
 */
export const cropImageLayout = (setting: CropSetting) => {
  const zoomPct = setting.zoom * 100;
  return {
    style: {
      position: 'absolute' as const,
      width: `${zoomPct}%` as const,
      height: `${zoomPct}%` as const,
      left: `${(100 - zoomPct) * (setting.x / 100)}%` as const,
      top: `${(100 - zoomPct) * (setting.y / 100)}%` as const,
    },
    contentPosition: { left: `${setting.x}%`, top: `${setting.y}%` } as ImageContentPosition,
  };
};

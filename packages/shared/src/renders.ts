import { z } from 'zod';

/** Image size: the short side in pixels (HD = 1080, like 1920 × 1080). */
export const renderSizeSchema = z.enum(['hd', '2k', '4k']);
export type RenderSize = z.infer<typeof renderSizeSchema>;
export const RENDER_SIZES: Record<RenderSize, { label: string; shortSide: number }> = {
  hd: { label: 'HD', shortSide: 1080 },
  '2k': { label: '2K', shortSide: 1440 },
  '4k': { label: '4K', shortSide: 2160 },
};

export const renderShapeSchema = z.enum(['wide', 'square', 'portrait']);
export type RenderShape = z.infer<typeof renderShapeSchema>;
/** Width ÷ height. */
export const RENDER_SHAPES: Record<RenderShape, { label: string; ratio: number }> = {
  wide: { label: 'Wide 16:9', ratio: 16 / 9 },
  square: { label: 'Square', ratio: 1 },
  portrait: { label: 'Portrait 4:5', ratio: 4 / 5 },
};

/**
 * Samples per pixel: more = cleaner light and shadows, but slower. Noise removal cleans the rest:
 * after it, 64 looked like 256 in tests (2026-12-16), so Fast (key `draft`, kept for saved
 * images) is the default for showing customers.
 */
export const renderQualitySchema = z.enum(['draft', 'standard', 'high']);
export type RenderQuality = z.infer<typeof renderQualitySchema>;
export const RENDER_QUALITY: Record<RenderQuality, { label: string; samples: number }> = {
  draft: { label: 'Fast', samples: 64 },
  standard: { label: 'Standard', samples: 128 },
  high: { label: 'High', samples: 512 },
};

export const renderFormatSchema = z.enum(['jpeg', 'png']);
export type RenderFormat = z.infer<typeof renderFormatSchema>;

/** Pixel size of an image; both sides even (video encoders need that later). */
export function renderDimensions(
  size: RenderSize,
  shape: RenderShape,
): { width: number; height: number } {
  const short = RENDER_SIZES[size].shortSide;
  const even = (value: number) => Math.round(value / 2) * 2;
  const { ratio } = RENDER_SHAPES[shape];
  return ratio >= 1
    ? { width: even(short * ratio), height: short }
    : { width: short, height: even(short / ratio) };
}

/** How an image was made; stored with it. */
export const renderSettingsSchema = z.object({
  size: renderSizeSchema,
  shape: renderShapeSchema,
  quality: renderQualitySchema,
  format: renderFormatSchema,
  width: z.number().int().min(16).max(8192),
  height: z.number().int().min(16).max(8192),
  samples: z.number().int().min(1).max(100_000),
  denoise: z.boolean(),
  watermark: z.boolean(),
  /** Soft light panel under a closed ceiling (added in Session 7; older images: false). */
  roomLight: z.boolean().default(false),
  /** Brightened automatically when too dark. */
  autoExposure: z.boolean().default(false),
  /** Exposure the image was made with (after auto brightness). */
  exposure: z.number().min(0).max(100).optional(),
  /** Name of the saved view, or null for "current view". */
  viewName: z.string().max(60).nullable(),
  /** How long the render took. */
  seconds: z.number().min(0).max(1_000_000),
  /** Set on a 4K copy made by AI upscaling: the image it was made from. */
  upscaledFrom: z.string().optional(),
});
export type RenderSettings = z.infer<typeof renderSettingsSchema>;

export const ACCEPTED_RENDER_TYPES = ['image/jpeg', 'image/png'] as const;
export const MAX_RENDER_FILE_BYTES = 80 * 1024 * 1024;

export const VIDEO_FPS = 30;
export const MAX_VIDEO_FILE_BYTES = 300 * 1024 * 1024;
/** Each move between two views takes this long by default (seconds). */
export const DEFAULT_SECONDS_PER_MOVE = 4;

/** Quick = live-view look (fast); photoreal = path traced per frame (slow, later). */
export const videoQualitySchema = z.enum(['quick', 'photoreal']);
export type VideoQuality = z.infer<typeof videoQualitySchema>;

/** How a walkthrough video was made; stored with it. */
export const videoSettingsSchema = z.object({
  kind: z.literal('video'),
  quality: videoQualitySchema,
  size: renderSizeSchema,
  shape: renderShapeSchema,
  width: z.number().int().min(16).max(8192),
  height: z.number().int().min(16).max(8192),
  fps: z.number().int().min(1).max(60),
  /** The saved views the camera moves through, in order. */
  viewNames: z.array(z.string().max(60)).min(2).max(50),
  secondsPerMove: z.number().min(0.5).max(60),
  intro: z.boolean(),
  outro: z.boolean(),
  /** Logo (or company name) in the corner. */
  watermark: z.boolean(),
  /** Photoreal only: samples per pixel per frame, noise removal, room light, brightness used. */
  frameSamples: z.number().int().min(1).max(10_000).optional(),
  denoise: z.boolean().optional(),
  roomLight: z.boolean().optional(),
  autoExposure: z.boolean().optional(),
  exposure: z.number().min(0).max(100).optional(),
  /** Length of the video. */
  durationSeconds: z.number().min(0).max(3600),
  /** How long making it took. */
  seconds: z.number().min(0).max(1_000_000),
});
export type VideoSettings = z.infer<typeof videoSettingsSchema>;

export const mediaFormatSchema = z.enum(['jpeg', 'png', 'mp4']);

/** A photoreal image or a video saved with a project version. */
export const renderSchema = z.object({
  id: z.string(),
  importId: z.string(),
  /** Version number of the import (v1, v2…). */
  version: z.number().int(),
  type: z.enum(['IMAGE', 'VIDEO']),
  width: z.number().int(),
  height: z.number().int(),
  format: mediaFormatSchema,
  settings: z.union([videoSettingsSchema, renderSettingsSchema]),
  createdByName: z.string().nullable(),
  createdAt: z.string(),
});
export type RenderRecord = z.infer<typeof renderSchema>;

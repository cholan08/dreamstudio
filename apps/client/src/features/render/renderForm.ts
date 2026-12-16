import {
  renderFormatSchema,
  renderQualitySchema,
  renderShapeSchema,
  renderSizeSchema,
  type RenderFormat,
  type RenderQuality,
  type RenderShape,
  type RenderSize,
} from '@dreamstudio/shared';

/** The Photoreal image window's choices. */
export interface RenderForm {
  viewId: string; // 'current' or a saved view ID
  size: RenderSize;
  shape: RenderShape;
  quality: RenderQuality;
  format: RenderFormat;
  denoise: boolean;
  watermark: boolean;
  roomLight: boolean;
  autoExposure: boolean;
  matchColours: boolean;
}

export const DEFAULT_RENDER_FORM: RenderForm = {
  viewId: 'current',
  size: 'hd',
  shape: 'wide',
  quality: 'draft', // "Fast"
  format: 'jpeg',
  denoise: true,
  watermark: true,
  roomLight: true,
  autoExposure: true,
  matchColours: true,
};

/**
 * Version of the remembered settings. 2 (2026-12-16): Fast became the default; settings saved
 * before it move from Standard (the old default) to Fast once. High stays High.
 */
export const RENDER_FORM_VERSION = 2;

const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

/** Remembered settings (any JSON) → a complete form; anything unknown falls back to the default. */
export function readSavedForm(value: unknown): RenderForm {
  const saved = (value && typeof value === 'object' ? value : {}) as Partial<
    Record<keyof RenderForm | 'version', unknown>
  >;
  const defaults = DEFAULT_RENDER_FORM;
  const quality = renderQualitySchema.catch(defaults.quality).parse(saved.quality);
  return {
    viewId: typeof saved.viewId === 'string' ? saved.viewId : defaults.viewId,
    size: renderSizeSchema.catch(defaults.size).parse(saved.size),
    shape: renderShapeSchema.catch(defaults.shape).parse(saved.shape),
    quality:
      saved.version === RENDER_FORM_VERSION || quality === 'high' ? quality : defaults.quality,
    format: renderFormatSchema.catch(defaults.format).parse(saved.format),
    denoise: bool(saved.denoise, defaults.denoise),
    watermark: bool(saved.watermark, defaults.watermark),
    roomLight: bool(saved.roomLight, defaults.roomLight),
    autoExposure: bool(saved.autoExposure, defaults.autoExposure),
    matchColours: bool(saved.matchColours, defaults.matchColours),
  };
}

const STORAGE_KEY = 'dreamstudio.renderSettings';

/** Last used settings (this browser only; falls back to the defaults). */
export function loadRenderForm(): RenderForm {
  try {
    return readSavedForm(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return DEFAULT_RENDER_FORM;
  }
}

export function saveRenderForm(form: RenderForm): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...form, version: RENDER_FORM_VERSION }));
  } catch {
    // private window or blocked storage: settings are just not remembered
  }
}

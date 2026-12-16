import type { RenderFormat } from '@dreamstudio/shared';

/** Size and place of the watermark: bottom right, scaled with the image. */
export function watermarkLayout(width: number, height: number) {
  const fontSize = Math.max(14, Math.round(Math.min(width, height) * 0.028));
  const margin = Math.round(fontSize * 1.1);
  return { fontSize, x: width - margin, y: height - margin };
}

/** What goes in the corner: the logo when the company has one, otherwise its name. */
export interface WatermarkMark {
  text: string;
  logo?: ImageBitmap | null;
}

/** Draws the company mark into the bottom-right corner (branding comes from company settings). */
export function drawWatermark(
  target: HTMLCanvasElement | CanvasRenderingContext2D,
  mark: WatermarkMark,
): void {
  const context = 'getContext' in target ? target.getContext('2d') : target;
  if (!context) return;
  const { width, height } = context.canvas;
  const { fontSize, x, y } = watermarkLayout(width, height);
  context.save();
  context.shadowColor = 'rgba(0, 0, 0, 0.45)';
  context.shadowBlur = fontSize * 0.35;
  if (mark.logo && mark.logo.width > 0 && mark.logo.height > 0) {
    const logoHeight = fontSize * 2.2;
    const logoWidth = Math.min(width * 0.25, (mark.logo.width / mark.logo.height) * logoHeight);
    const drawnHeight = (logoWidth / mark.logo.width) * mark.logo.height;
    context.globalAlpha = 0.92;
    context.drawImage(mark.logo, x - logoWidth, y - drawnHeight, logoWidth, drawnHeight);
  } else if (mark.text.trim()) {
    context.font = `600 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    context.textAlign = 'right';
    context.textBaseline = 'alphabetic';
    context.fillStyle = 'rgba(255, 255, 255, 0.88)';
    context.fillText(mark.text.trim(), x, y);
  }
  context.restore();
}

/**
 * The company mark alone on a transparent image of the given size (PNG), placed exactly as
 * `drawWatermark` places it. Laid on a 4K AI copy after upscaling, so the logo stays sharp.
 */
export function logoLayer(width: number, height: number, mark: WatermarkMark): Promise<Blob> {
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  drawWatermark(layer, mark);
  return canvasToBlob(layer, 'png');
}

/** A copy of a canvas (e.g. the image before the logo goes on). */
export function copyCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.width = source.width;
  copy.height = source.height;
  copy.getContext('2d')?.drawImage(source, 0, 0);
  return copy;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: RenderFormat,
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not create the image file.'))),
      format === 'png' ? 'image/png' : 'image/jpeg',
      quality,
    ),
  );
}

/** Small JPEG for the renders list. */
export function makeThumbnail(image: HTMLCanvasElement, maxSide = 480): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const thumb = document.createElement('canvas');
  thumb.width = Math.max(1, Math.round(image.width * scale));
  thumb.height = Math.max(1, Math.round(image.height * scale));
  const context = thumb.getContext('2d');
  context?.drawImage(image, 0, 0, thumb.width, thumb.height);
  return canvasToBlob(thumb, 'jpeg', 0.8);
}

/** "Smith kitchen – View 1 – 4K.jpg", safe as a file name. */
export function renderFileName(parts: string[], format: RenderFormat | 'mp4'): string {
  const base = parts
    .filter((part) => part.trim())
    .join(' – ')
    .replace(/[\\/:*?"<>|]+/g, '')
    .trim();
  const extension = format === 'jpeg' ? 'jpg' : format;
  return `${base || 'render'}.${extension}`;
}

/** "1 min 05 s" / "42 s". */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return minutes > 0 ? `${minutes} min ${String(rest).padStart(2, '0')} s` : `${rest} s`;
}

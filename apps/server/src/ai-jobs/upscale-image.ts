import sharp from 'sharp';

/** Biggest image we read (a 4K portrait is 2160 × 2700 = 5.8 MP; fal may add a little). */
const MAX_PIXELS = 40_000_000;

/** Width and height of a PNG file, or null when it is not a PNG. */
export async function pngSize(bytes: Buffer): Promise<{ width: number; height: number } | null> {
  try {
    const meta = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata();
    return meta.format === 'png' && meta.width && meta.height
      ? { width: meta.width, height: meta.height }
      : null;
  } catch {
    return null;
  }
}

export interface FinishUpscaleOptions {
  width: number;
  height: number;
  /** The file type the designer chose for the original image. */
  format: 'jpeg' | 'png';
  /** The company logo layer at full size (transparent PNG), drawn by the browser. */
  overlay?: Buffer | null;
}

/**
 * The upscaler's lossless result → the saved 4K file: exactly the target size, the logo laid on
 * at full sharpness (it was left off the image sent to the AI), then encoded once — JPEG at high
 * quality without colour subsampling, or PNG.
 */
export async function finishUpscaledImage(
  bytes: Buffer,
  { width, height, format, overlay }: FinishUpscaleOptions,
): Promise<Buffer> {
  let image = sharp(bytes, { limitInputPixels: MAX_PIXELS }).resize(width, height, {
    fit: 'fill',
    kernel: 'lanczos3',
  });
  if (overlay) {
    // Composite applies after the resize; flatten first so the logo lands on the final pixels.
    const base = await image.png().toBuffer();
    image = sharp(base).composite([{ input: overlay, top: 0, left: 0 }]);
  }
  return format === 'png'
    ? image.png({ compressionLevel: 6 }).toBuffer()
    : image.jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
}

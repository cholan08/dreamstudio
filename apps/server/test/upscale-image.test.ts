import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { finishUpscaledImage, pngSize } from '../src/ai-jobs/upscale-image';

/** A flat grey image, as the upscaler's lossless result. */
const grey = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#808080' } })
    .png()
    .toBuffer();

/** A transparent logo layer with one white square at the bottom right. */
async function logoLayer(width: number, height: number) {
  const square = await sharp({
    create: { width: 40, height: 20, channels: 4, background: '#ffffffff' },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width, height, channels: 4, background: '#00000000' } })
    .composite([{ input: square, left: width - 50, top: height - 30 }])
    .png()
    .toBuffer();
}

const pixel = async (image: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(image).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
};

describe('4K image after AI upscaling', () => {
  it('reads PNG sizes and refuses other files', async () => {
    expect(await pngSize(await grey(32, 18))).toEqual({ width: 32, height: 18 });
    const jpeg = await sharp(await grey(32, 18))
      .jpeg()
      .toBuffer();
    expect(await pngSize(jpeg)).toBeNull();
    expect(await pngSize(Buffer.from('not an image'))).toBeNull();
  });

  it('lays the logo on at full size and saves a high-quality JPEG of the exact size', async () => {
    const result = await finishUpscaledImage(await grey(400, 226), {
      width: 400,
      height: 225, // fal may round the size: it is fitted exactly
      format: 'jpeg',
      overlay: await logoLayer(400, 225),
    });
    const meta = await sharp(result).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 400, 225]);
    expect(meta.chromaSubsampling).toBe('4:4:4');
    const [logo] = await pixel(result, 400 - 30, 225 - 20);
    const [image] = await pixel(result, 50, 50);
    expect(logo).toBeGreaterThan(245); // the white logo
    expect(Math.abs(image! - 128)).toBeLessThan(4); // the picture untouched
  });

  it('keeps PNG when the original was PNG, and works without a logo', async () => {
    const result = await finishUpscaledImage(await grey(64, 36), {
      width: 64,
      height: 36,
      format: 'png',
    });
    expect((await sharp(result).metadata()).format).toBe('png');
    expect(await pixel(result, 63, 35)).toEqual([128, 128, 128]);
  });
});

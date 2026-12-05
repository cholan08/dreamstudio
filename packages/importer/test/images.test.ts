import { unzlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { decodeBmp, decodeTga, encodePng, toWebImage } from '../src/images.js';

/** A 2 × 2 24-bit bitmap, stored bottom-up: red green / blue white (top row first). */
function bmp24(): Uint8Array {
  const rowStride = 8; // 2 pixels × 3 bytes, padded to 4
  const data = 54 + rowStride * 2;
  const b = new Uint8Array(data);
  const view = new DataView(b.buffer);
  b[0] = 0x42;
  b[1] = 0x4d;
  view.setUint32(2, data, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, 2, true);
  view.setInt32(22, 2, true); // positive: bottom row first
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  // bottom row: blue, white (B G R)
  b.set([255, 0, 0, 255, 255, 255], 54);
  // top row: red, green
  b.set([0, 0, 255, 0, 255, 0], 54 + rowStride);
  return b;
}

/** A 2 × 1 32-bit TGA, top-left origin, with alpha. */
function tga32(): Uint8Array {
  const b = new Uint8Array(18 + 8);
  b[2] = 2; // true colour
  new DataView(b.buffer).setUint16(12, 2, true);
  new DataView(b.buffer).setUint16(14, 1, true);
  b[16] = 32;
  b[17] = 0x28; // top-left origin, 8 alpha bits
  b.set([0, 0, 255, 128, 255, 0, 0, 255], 18); // red (half see-through), blue
  return b;
}

describe('texture images', () => {
  it('decodes a 24-bit bitmap (bottom-up rows)', () => {
    const { width, height, rgba } = decodeBmp(bmp24());
    expect([width, height]).toEqual([2, 2]);
    expect([...rgba]).toEqual([
      255,
      0,
      0,
      255,
      0,
      255,
      0,
      255, // top: red, green
      0,
      0,
      255,
      255,
      255,
      255,
      255,
      255, // bottom: blue, white
    ]);
  });

  it('decodes a 32-bit TGA with alpha', () => {
    const { width, height, rgba } = decodeTga(tga32());
    expect([width, height]).toEqual([2, 1]);
    expect([...rgba]).toEqual([255, 0, 0, 128, 0, 0, 255, 255]);
  });

  it('decodes run-length encoded TGA', () => {
    const b = new Uint8Array(18 + 4);
    b[2] = 10; // RLE true colour
    new DataView(b.buffer).setUint16(12, 3, true);
    new DataView(b.buffer).setUint16(14, 1, true);
    b[16] = 24;
    b[17] = 0x20;
    b.set([0x82, 10, 20, 30], 18); // one run of 3 × (B10 G20 R30)
    const { rgba } = decodeTga(b);
    expect([...rgba]).toEqual([30, 20, 10, 255, 30, 20, 10, 255, 30, 20, 10, 255]);
  });

  it('writes a valid PNG (RGB when opaque)', () => {
    const png = encodePng({ width: 1, height: 1, rgba: new Uint8Array([1, 2, 3, 255]) });
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png[25]).toBe(2); // colour type RGB
    const view = new DataView(png.buffer);
    const idatLength = view.getUint32(33);
    const pixels = unzlibSync(png.subarray(41, 41 + idatLength));
    expect([...pixels]).toEqual([0, 1, 2, 3]); // filter byte + RGB
  });

  it('converts a bitmap to PNG and keeps JPEG / PNG as they are', () => {
    const converted = toWebImage(bmp24(), 'images/Oak.bmp');
    expect(converted.ok && converted.image.mimeType).toBe('image/png');
    expect(converted.ok && converted.image.fileName).toBe('images/Oak.png');

    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
    // Named .bmp but really a JPEG: the content decides.
    const kept = toWebImage(jpeg, 'wood.bmp');
    expect(kept.ok && kept.image.mimeType).toBe('image/jpeg');
    expect(kept.ok && kept.image.bytes).toBe(jpeg);
  });

  it('reports formats it cannot read', () => {
    const gif = new TextEncoder().encode('GIF89a......');
    expect(toWebImage(gif, 'tile.gif')).toEqual({ ok: false, reason: 'unsupported' });
    expect(toWebImage(new Uint8Array([0x42, 0x4d, 1, 2]), 'bad.bmp')).toEqual({
      ok: false,
      reason: 'unsupported',
    });
  });
});

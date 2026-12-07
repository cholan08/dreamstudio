import { zlibSync } from 'fflate';

/**
 * Texture images for the GLB. glTF (and every browser) reads JPEG and PNG; Cabinet Vision
 * material libraries can also hold BMP or TGA pictures, which are converted to PNG here.
 * Other formats (TIFF, GIF, …) are reported by name so the designer can re-save them.
 */

/** A texture image in a format glTF reads. */
export interface WebImage {
  bytes: Uint8Array;
  mimeType: 'image/jpeg' | 'image/png';
  fileName: string;
}

export type WebImageResult =
  { ok: true; image: WebImage } | { ok: false; reason: 'unsupported' | 'damaged' };

/** Image files the importer looks for in an export (ZIP or folder). */
export const TEXTURE_FILE_PATTERN = /\.(jpe?g|png|bmp|dib|tga|gif|tiff?|webp)$/i;

interface Pixels {
  width: number;
  height: number;
  /** 4 bytes per pixel, rows top to bottom. */
  rgba: Uint8Array;
}

const MAX_SIDE = 16384;

class UnsupportedImage extends Error {}

const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = (b: Uint8Array) =>
  b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isBmp = (b: Uint8Array) => b.length > 26 && b[0] === 0x42 && b[1] === 0x4d;

const withExtension = (fileName: string, extension: string) =>
  `${fileName.replace(/\.[^./\\]+$/, '')}.${extension}`;

/**
 * Returns the image as JPEG / PNG. The content decides (some exports name a JPEG `.bmp`);
 * BMP and TGA are converted to PNG.
 */
export function toWebImage(bytes: Uint8Array, fileName: string): WebImageResult {
  if (isJpeg(bytes)) {
    return { ok: true, image: { bytes, mimeType: 'image/jpeg', fileName } };
  }
  if (isPng(bytes)) {
    return { ok: true, image: { bytes, mimeType: 'image/png', fileName } };
  }
  let pixels: Pixels;
  try {
    if (isBmp(bytes)) pixels = decodeBmp(bytes);
    else if (/\.tga$/i.test(fileName)) pixels = decodeTga(bytes);
    else return { ok: false, reason: 'unsupported' };
  } catch (error) {
    return { ok: false, reason: error instanceof UnsupportedImage ? 'unsupported' : 'damaged' };
  }
  return {
    ok: true,
    image: {
      bytes: encodePng(pixels),
      mimeType: 'image/png',
      fileName: withExtension(fileName, 'png'),
    },
  };
}

function checkSize(width: number, height: number) {
  if (!(width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE)) {
    throw new Error(`Bad image size ${width} × ${height}.`);
  }
}

/** A bit mask → (shift, scale to 0…255). */
function maskReader(mask: number): (value: number) => number {
  if (mask === 0) return () => 255;
  let shift = 0;
  while (((mask >>> shift) & 1) === 0) shift++;
  const max = mask >>> shift;
  return (value) => Math.round((((value & mask) >>> shift) * 255) / max);
}

/** Windows bitmap: 1 / 4 / 8-bit palette, 16 / 24 / 32-bit, uncompressed or bit fields. */
export function decodeBmp(b: Uint8Array): Pixels {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const dataOffset = view.getUint32(10, true);
  const headerSize = view.getUint32(14, true);
  const core = headerSize === 12; // OS/2 header
  const width = core ? view.getUint16(18, true) : view.getInt32(18, true);
  const rawHeight = core ? view.getInt16(20, true) : view.getInt32(22, true);
  const bpp = view.getUint16(core ? 24 : 28, true);
  const compression = core ? 0 : view.getUint32(30, true);
  const colorsUsed = core ? 0 : view.getUint32(46, true);
  const topDown = rawHeight < 0;
  const height = Math.abs(rawHeight);
  checkSize(width, height);

  // 0 = plain, 3 = bit fields, 6 = bit fields with alpha. RLE and embedded JPEG / PNG are rare.
  if (compression !== 0 && compression !== 3 && compression !== 6) throw new UnsupportedImage();

  let masks: [number, number, number, number] | null = null;
  if (compression === 3 || compression === 6) {
    const hasAlphaMask = compression === 6 || headerSize >= 56;
    masks = [
      view.getUint32(54, true),
      view.getUint32(58, true),
      view.getUint32(62, true),
      hasAlphaMask ? view.getUint32(66, true) : 0,
    ];
  } else if (bpp === 16) {
    masks = [0x7c00, 0x03e0, 0x001f, 0];
  }
  const readers = masks?.map(maskReader);

  const palette: number[][] = [];
  if (bpp <= 8) {
    const entrySize = core ? 3 : 4;
    const count = colorsUsed || 1 << bpp;
    const start = 14 + headerSize;
    for (let i = 0; i < count; i++) {
      const at = start + i * entrySize;
      palette.push([b[at + 2] ?? 0, b[at + 1] ?? 0, b[at] ?? 0]);
    }
  } else if (bpp !== 16 && bpp !== 24 && bpp !== 32) {
    throw new UnsupportedImage();
  }

  const stride = Math.floor((bpp * width + 31) / 32) * 4;
  if (dataOffset + stride * height > b.length) throw new Error('The bitmap is cut short.');
  const rgba = new Uint8Array(width * height * 4);
  let anyAlpha = false;

  for (let row = 0; row < height; row++) {
    const y = topDown ? row : height - 1 - row;
    const line = dataOffset + row * stride;
    for (let x = 0; x < width; x++) {
      const out = (y * width + x) * 4;
      let r = 0;
      let g = 0;
      let bl = 0;
      let a = 255;
      if (bpp <= 8) {
        const bitIndex = x * bpp;
        const byte = b[line + (bitIndex >> 3)] ?? 0;
        const index = (byte >> (8 - bpp - (bitIndex & 7))) & ((1 << bpp) - 1);
        [r, g, bl] = palette[index] ?? [0, 0, 0];
      } else if (bpp === 24) {
        const at = line + x * 3;
        bl = b[at] ?? 0;
        g = b[at + 1] ?? 0;
        r = b[at + 2] ?? 0;
      } else {
        const value =
          bpp === 16 ? view.getUint16(line + x * 2, true) : view.getUint32(line + x * 4, true);
        if (readers) {
          r = readers[0]!(value);
          g = readers[1]!(value);
          bl = readers[2]!(value);
          if (masks && masks[3] !== 0) a = readers[3]!(value);
        } else {
          // 32-bit without masks: B G R and an unused byte.
          bl = value & 0xff;
          g = (value >>> 8) & 0xff;
          r = (value >>> 16) & 0xff;
        }
      }
      if (a !== 255) anyAlpha = true;
      rgba[out] = r;
      rgba[out + 1] = g;
      rgba[out + 2] = bl;
      rgba[out + 3] = a;
    }
  }
  // An alpha mask that is zero everywhere means "not used", not "invisible".
  if (anyAlpha && rgba.every((value, i) => i % 4 !== 3 || value === 0)) {
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  }
  return { width, height, rgba };
}

/** Truevision TGA: true colour, grey and colour-mapped, plain or run-length encoded. */
export function decodeTga(b: Uint8Array): Pixels {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const idLength = b[0] ?? 0;
  const colorMapType = b[1] ?? 0;
  const imageType = b[2] ?? 0;
  const mapFirst = view.getUint16(3, true);
  const mapLength = view.getUint16(5, true);
  const mapEntryBits = b[7] ?? 0;
  const width = view.getUint16(12, true);
  const height = view.getUint16(14, true);
  const depth = b[16] ?? 0;
  const descriptor = b[17] ?? 0;
  checkSize(width, height);

  const rle = imageType >= 9;
  const kind = imageType & 7; // 1 = colour-mapped, 2 = true colour, 3 = grey
  if (![1, 2, 3].includes(kind) || ![8, 16, 24, 32].includes(depth)) throw new UnsupportedImage();

  let at = 18 + idLength;
  const readColor = (bits: number, offset: number): [number, number, number, number] => {
    if (bits === 8) {
      const v = b[offset] ?? 0;
      return [v, v, v, 255];
    }
    if (bits === 16) {
      const v = view.getUint16(offset, true);
      return [
        Math.round((((v >> 10) & 31) * 255) / 31),
        Math.round((((v >> 5) & 31) * 255) / 31),
        Math.round(((v & 31) * 255) / 31),
        255,
      ];
    }
    return [
      b[offset + 2] ?? 0,
      b[offset + 1] ?? 0,
      b[offset] ?? 0,
      bits === 32 ? (b[offset + 3] ?? 255) : 255,
    ];
  };

  const palette: [number, number, number, number][] = [];
  if (colorMapType === 1) {
    const entryBytes = Math.ceil(mapEntryBits / 8);
    for (let i = 0; i < mapLength; i++) palette.push(readColor(mapEntryBits, at + i * entryBytes));
    at += mapLength * entryBytes;
  }

  const pixelBytes = depth / 8;
  const pixel = (offset: number): [number, number, number, number] => {
    if (kind === 1) {
      const index = (depth === 16 ? view.getUint16(offset, true) : (b[offset] ?? 0)) - mapFirst;
      return palette[index] ?? [0, 0, 0, 255];
    }
    if (kind === 3) {
      const v = b[offset] ?? 0;
      return [v, v, v, 255];
    }
    return readColor(depth, offset);
  };

  const count = width * height;
  const linear = new Uint8Array(count * 4); // in file order
  let written = 0;
  const put = (color: [number, number, number, number]) => {
    linear.set(color, written * 4);
    written++;
  };
  if (rle) {
    while (written < count) {
      if (at >= b.length) throw new Error('The TGA image is cut short.');
      const header = b[at++] ?? 0;
      const run = (header & 0x7f) + 1;
      if (header & 0x80) {
        const color = pixel(at);
        at += pixelBytes;
        for (let i = 0; i < run && written < count; i++) put(color);
      } else {
        for (let i = 0; i < run && written < count; i++) {
          put(pixel(at));
          at += pixelBytes;
        }
      }
    }
  } else {
    if (at + count * pixelBytes > b.length) throw new Error('The TGA image is cut short.');
    for (let i = 0; i < count; i++) {
      put(pixel(at));
      at += pixelBytes;
    }
  }

  // Rows are stored bottom to top unless bit 5 of the descriptor is set.
  const topFirst = (descriptor & 0x20) !== 0;
  const rgba = new Uint8Array(count * 4);
  for (let row = 0; row < height; row++) {
    const y = topFirst ? row : height - 1 - row;
    rgba.set(linear.subarray(row * width * 4, (row + 1) * width * 4), y * width * 4);
  }
  // Alpha bits that are all zero mean "not used".
  const alphaBits = descriptor & 0x0f;
  let alphaUsed = false;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] !== 0) {
      alphaUsed = true;
      break;
    }
  }
  if (alphaBits === 0 || !alphaUsed) for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  return { width, height, rgba };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Writes 8-bit RGB (opaque) or RGBA PNG. */
export function encodePng({ width, height, rgba }: Pixels): Uint8Array {
  let opaque = true;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] !== 255) {
      opaque = false;
      break;
    }
  }
  const channels = opaque ? 3 : 4;
  const stride = width * channels + 1;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      const to = y * stride + 1 + x * channels;
      raw[to] = rgba[from] ?? 0;
      raw[to + 1] = rgba[from + 1] ?? 0;
      raw[to + 2] = rgba[from + 2] ?? 0;
      if (!opaque) raw[to + 3] = rgba[from + 3] ?? 255;
    }
  }
  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, width);
  headerView.setUint32(4, height);
  header[8] = 8; // bits per channel
  header[9] = opaque ? 2 : 6; // RGB / RGBA
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlibSync(raw, { level: 6 })),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

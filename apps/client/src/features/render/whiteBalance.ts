/**
 * Colours like the live view. A path tracer lets light bounce: in a closed room, warm lamps and
 * warm surfaces (wood, beige floors) tint each other more with every bounce, so a photoreal image
 * comes out much warmer than the live view, which is lit mostly by neutral environment light.
 * A camera fixes this with white balance; we do the same: per-channel gains, applied before tone
 * mapping (like a camera's), adjusted while the image renders until its average colour matches
 * the live view's from the same camera. Brightness stays with auto brightness.
 */

export type Vec3 = [number, number, number];

export const NEUTRAL_BALANCE: Vec3 = [1, 1, 1];

/** Red and blue are never raised or lowered more than this against green (the gains' limits). */
const MAX_GAIN = 2;
const MIN_GAIN = 0.5;

const luminance = ([r, g, b]: Vec3): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const srgbToLinear = (value: number): number => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * three.js's ACES Filmic tone mapping (`tonemapping_pars_fragment`, three 0.187) on the CPU:
 * linear scene colour → linear display colour (0–1). Used to see the live view as the designer
 * sees it. `whiteBalance.test.ts` checks the constants against three.js.
 */
export function acesFilmic([r0, g0, b0]: Vec3, exposure: number): Vec3 {
  const scale = exposure / 0.6;
  const r = r0 * scale;
  const g = g0 * scale;
  const b = b0 * scale;
  const fit = (v: number) =>
    (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const ri = fit(0.59719 * r + 0.35458 * g + 0.04823 * b);
  const gi = fit(0.076 * r + 0.90834 * g + 0.01566 * b);
  const bi = fit(0.0284 * r + 0.13383 * g + 0.83777 * b);
  return [
    clamp01(1.60475 * ri - 0.53108 * gi - 0.07367 * bi),
    clamp01(-0.10208 * ri + 1.10813 * gi - 0.00605 * bi),
    clamp01(-0.00327 * ri - 0.07276 * gi + 1.07602 * bi),
  ];
}

/** Average display colour (linear) of linear scene pixels (RGBA floats), tone mapped first. */
export function averageToneMapped(rgba: ArrayLike<number>, exposure: number): Vec3 {
  const sum: Vec3 = [0, 0, 0];
  let count = 0;
  for (let i = 0; i + 2 < rgba.length; i += 4) {
    const pixel: Vec3 = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!];
    if (!pixel.every(Number.isFinite)) continue;
    const [r, g, b] = acesFilmic(pixel, exposure);
    sum[0] += r;
    sum[1] += g;
    sum[2] += b;
    count++;
  }
  return count ? [sum[0] / count, sum[1] / count, sum[2] / count] : [0, 0, 0];
}

/** Average display colour (linear) of 8-bit sRGB pixels, e.g. a small copy of the image. */
export function averageDisplayed(rgba: ArrayLike<number>): Vec3 {
  const sum: Vec3 = [0, 0, 0];
  let count = 0;
  for (let i = 0; i + 2 < rgba.length; i += 4) {
    sum[0] += srgbToLinear(rgba[i]!);
    sum[1] += srgbToLinear(rgba[i + 1]!);
    sum[2] += srgbToLinear(rgba[i + 2]!);
    count++;
  }
  return count ? [sum[0] / count, sum[1] / count, sum[2] / count] : [0, 0, 0];
}

/** The colour of an average without its brightness (luminance 1); null when too dark to tell. */
export function colourBalance(average: Vec3): Vec3 | null {
  const value = luminance(average);
  if (!(value > 1e-4)) return null;
  return [average[0] / value, average[1] / value, average[2] / value];
}

/**
 * Next white-balance gains: moves the image's colour (`measured`) toward the live view's
 * (`target`), a damped step at a time. Red and blue stay within MIN_GAIN–MAX_GAIN of green, and
 * the gains keep the brightness (luminance 1), so they only change colour.
 */
export function whiteBalanceStep(gains: Vec3, measured: Vec3 | null, target: Vec3 | null): Vec3 {
  if (!measured || !target) return gains;
  const stepped = gains.map((gain, i) => {
    const ratio = target[i]! / Math.max(measured[i]!, 1e-4);
    return gain * Math.min(2, Math.max(0.5, ratio)) ** 0.8;
  }) as Vec3;
  const green = stepped[1];
  if (!(green > 0)) return gains;
  const limit = (value: number) => Math.min(MAX_GAIN, Math.max(MIN_GAIN, value / green));
  const relative: Vec3 = [limit(stepped[0]), 1, limit(stepped[2])];
  const value = luminance(relative);
  return relative.map((gain) => gain / value) as Vec3;
}

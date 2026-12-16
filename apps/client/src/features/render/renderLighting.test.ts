import { describe, expect, it } from 'vitest';
import {
  autoExposureStep,
  logAverageLuminance,
  logAverageToneMapped,
  MAX_AUTO_EXPOSURE_BOOST,
  MAX_AUTO_EXPOSURE_CUT,
} from './renderLighting';
import { acesFilmic } from './whiteBalance';

const pixels = (value: number, count = 16) => new Array<number>(count * 4).fill(value);

describe('auto brightness', () => {
  it('measures dark images as dark and bright ones as bright', () => {
    expect(logAverageLuminance(pixels(10))).toBeLessThan(0.01);
    expect(logAverageLuminance(pixels(255))).toBeCloseTo(1, 3);
  });

  it('is not thrown off much by a small bright window', () => {
    const image = pixels(120, 100);
    image.splice(0, 8, 255, 255, 255, 255, 255, 255, 255, 255);
    expect(logAverageLuminance(image)).toBeCloseTo(logAverageLuminance(pixels(120, 100)), 1);
  });

  it('raises the exposure of a dark image, step by step', () => {
    const next = autoExposureStep(1, 0.005, 1);
    expect(next).toBe(4); // at most ×4 per step
    expect(autoExposureStep(next, 0.05, 1)).toBeGreaterThan(next);
  });

  it('never goes below the designer’s exposure or above the limit', () => {
    expect(autoExposureStep(1, 0.9, 1)).toBe(1); // bright already: unchanged
    expect(autoExposureStep(0.85 * 15, 0.001, 0.85)).toBeCloseTo(0.85 * MAX_AUTO_EXPOSURE_BOOST);
  });

  it('ignores an empty measurement (nothing drawn yet)', () => {
    expect(autoExposureStep(2, 0, 1)).toBe(2);
    expect(autoExposureStep(2, 0, 1, 0.2)).toBe(2);
  });
});

describe('auto brightness like the live view', () => {
  it('darkens an image that is brighter than the live view (light bouncing around)', () => {
    const next = autoExposureStep(1, 0.6, 1, 0.1);
    expect(next).toBeLessThan(1);
    expect(next).toBe(0.5); // at most ×0.5 per step
  });

  it('brightens an image that is darker than the live view', () => {
    expect(autoExposureStep(1, 0.02, 1, 0.1)).toBeGreaterThan(1);
  });

  it('settles where the image matches the live view', () => {
    expect(autoExposureStep(1.3, 0.1, 1, 0.1)).toBeCloseTo(1.3);
  });

  it('stays between the limits around the designer’s exposure', () => {
    expect(autoExposureStep(1 / MAX_AUTO_EXPOSURE_CUT, 0.9, 1, 0.01)).toBe(
      1 / MAX_AUTO_EXPOSURE_CUT,
    );
    expect(autoExposureStep(15, 0.001, 1, 0.5)).toBe(MAX_AUTO_EXPOSURE_BOOST);
  });

  it('measures the live view as it is shown (ACES, live exposure), like the image', () => {
    // A grey scene: the live measure equals the image measure of the same displayed grey.
    const scene = 0.18;
    const shown = acesFilmic([scene, scene, scene], 1)[0];
    const live = logAverageToneMapped(new Array<number>(16 * 4).fill(scene), 1);
    const encoded = Math.round(
      255 * (shown <= 0.0031308 ? shown * 12.92 : 1.055 * shown ** (1 / 2.4) - 0.055),
    );
    expect(live).toBeCloseTo(logAverageLuminance(pixels(encoded)), 2);
    // Brighter with a higher live exposure; empty or broken pixels are skipped.
    expect(logAverageToneMapped(new Array<number>(16 * 4).fill(scene), 2)).toBeGreaterThan(live);
    expect(logAverageToneMapped([Number.NaN, 0, 0, 1], 1)).toBe(0);
  });
});

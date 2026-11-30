import { describe, expect, it } from 'vitest';
import { autoExposureStep, logAverageLuminance, MAX_AUTO_EXPOSURE_BOOST } from './renderLighting';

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
  });
});

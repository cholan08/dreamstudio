import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import {
  addRoomLight,
  autoExposureStep,
  logAverageLuminance,
  logAverageToneMapped,
  MAX_AUTO_EXPOSURE_BOOST,
  MAX_AUTO_EXPOSURE_CUT,
  visibleCeilingBox,
} from './renderLighting';
import { acesFilmic } from './whiteBalance';

const pixels = (value: number, count = 16) => new Array<number>(count * 4).fill(value);

/** A 3 × 3 m board, 2 cm thick, centred at height `y`. */
const board = (y: number) => {
  const mesh = new Mesh(new BoxGeometry(3, 0.02, 3), new MeshBasicMaterial());
  mesh.position.y = y;
  return mesh;
};

/** A false ceiling from the Ceiling tool: its board, and a cove's live-only glowing strip. */
const falseCeiling = (y: number) => {
  const group = new Group();
  group.userData.itemRef = { kind: 'ceiling', id: 'c1' };
  const strip = board(y - 0.4);
  strip.userData.liveOnly = true;
  group.add(board(y), strip);
  return group;
};

describe('room light under a closed ceiling', () => {
  it('also goes under a false ceiling from the Ceiling tool (Day mood: else a black room)', () => {
    const scene = new Scene();
    scene.add(falseCeiling(2.5));
    scene.updateMatrixWorld(true);
    expect(visibleCeilingBox(scene)?.min.y).toBeCloseTo(2.49); // the board, not the strip
    const remove = addRoomLight(scene);
    expect(scene.getObjectByName('photoreal-room-light')?.position.y).toBeCloseTo(2.48);
    remove();
    expect(scene.getObjectByName('photoreal-room-light')).toBeUndefined();
  });

  it("still goes under the design's own ceiling parts", () => {
    const scene = new Scene();
    const part = board(2.6);
    part.userData = { kind: 'part', category: 'CEIL' };
    scene.add(part);
    scene.updateMatrixWorld(true);
    expect(visibleCeilingBox(scene)?.max.y).toBeCloseTo(2.61);
  });

  it('adds nothing in a room open at the top, or under a hidden ceiling', () => {
    const scene = new Scene();
    scene.add(board(0)); // a floor closes nothing
    const hidden = falseCeiling(2.5);
    hidden.visible = false;
    scene.add(hidden);
    scene.updateMatrixWorld(true);
    expect(visibleCeilingBox(scene)).toBeNull();
    addRoomLight(scene);
    expect(scene.getObjectByName('photoreal-room-light')).toBeUndefined();
  });
});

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

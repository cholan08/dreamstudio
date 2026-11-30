import { describe, expect, it } from 'vitest';
import type { CameraView } from '@dreamstudio/shared';
import {
  createCameraPath,
  easeInOut,
  FADE_SECONDS,
  HOLD_SECONDS,
  INTRO_SECONDS,
  OUTRO_SECONDS,
  pathSeconds,
  videoTimeline,
} from './cameraPath';
import { fitInside, textColorOn } from './titleCard';

const view = (position: [number, number, number], fovDeg = 50): CameraView => ({
  id: String(position),
  name: 'v',
  mode: 'orbit',
  position,
  target: [0, 1, 0],
  fovDeg,
});

describe('camera path', () => {
  const views = [view([5, 2, 0]), view([0, 2, 5], 40), view([-5, 2, 0], 60)];
  const path = createCameraPath(views, 4);

  it('lasts one move per pair of views, plus a hold at both ends', () => {
    expect(pathSeconds(3, 4)).toBe(8 + 2 * HOLD_SECONDS);
    expect(pathSeconds(1, 4)).toBe(0);
  });

  it('starts at the first view, passes the middle one, and ends at the last', () => {
    expect(path(0).position).toEqual([5, 2, 0]);
    const middle = path(HOLD_SECONDS + 4).position;
    expect(middle[0]).toBeCloseTo(0);
    expect(middle[2]).toBeCloseTo(5);
    expect(path(pathSeconds(3, 4)).position[0]).toBeCloseTo(-5);
    expect(path(pathSeconds(3, 4)).fovDeg).toBeCloseTo(60);
  });

  it('stands still during the hold and moves smoothly', () => {
    expect(path(HOLD_SECONDS * 0.5).position).toEqual(path(0).position);
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(1)).toBeCloseTo(1);
  });

  it('needs two views', () => {
    expect(() => createCameraPath([view([0, 0, 0])], 4)).toThrow();
  });
});

describe('video timeline', () => {
  it('adds intro and outro around the path', () => {
    const timeline = videoTimeline(10, true, true);
    expect(timeline.total).toBe(INTRO_SECONDS + 10 + OUTRO_SECONDS);
    expect(timeline.at(1).kind).toBe('intro');
    expect(timeline.at(INTRO_SECONDS + 5)).toMatchObject({
      kind: 'path',
      pathSeconds: 5,
      card: null,
    });
    expect(timeline.at(timeline.total - 0.1).kind).toBe('outro');
  });

  it('fades the cards into the room and out of it', () => {
    const timeline = videoTimeline(10, true, true);
    const start = timeline.at(INTRO_SECONDS + FADE_SECONDS / 2);
    expect(start).toMatchObject({ kind: 'path', card: 'intro' });
    expect(start.cardAlpha).toBeCloseTo(0.5);
    const end = timeline.at(INTRO_SECONDS + 10 - FADE_SECONDS / 2);
    expect(end).toMatchObject({ kind: 'path', card: 'outro' });
    expect(end.cardAlpha).toBeCloseTo(0.5);
  });

  it('is only the path without cards', () => {
    const timeline = videoTimeline(10, false, false);
    expect(timeline.total).toBe(10);
    expect(timeline.at(0)).toMatchObject({ kind: 'path', pathSeconds: 0, cardAlpha: 0 });
  });
});

describe('title card', () => {
  it('picks readable text colours', () => {
    expect(textColorOn('#1f2937')).toBe('#ffffff');
    expect(textColorOn('#f5f5f5')).toBe('#111111');
  });

  it('fits a logo inside its box keeping its shape', () => {
    expect(fitInside(400, 100, 200, 200)).toEqual({ width: 200, height: 50 });
    expect(fitInside(100, 400, 200, 200)).toEqual({ width: 50, height: 200 });
    expect(fitInside(0, 0, 200, 200)).toEqual({ width: 0, height: 0 });
  });
});

import { CatmullRomCurve3, Vector3 } from 'three';
import type { CameraView } from '@dreamstudio/shared';
import type { CameraState } from '../editor/cameraBridge';

/** The camera stands still this long at the first and the last view. */
export const HOLD_SECONDS = 1;
/** Branded cards at the start / end, and the fade between card and room. */
export const INTRO_SECONDS = 3;
export const OUTRO_SECONDS = 3;
export const FADE_SECONDS = 0.6;

/** Length of the camera movement for a number of views. */
export function pathSeconds(viewCount: number, secondsPerMove: number): number {
  return viewCount < 2 ? 0 : (viewCount - 1) * secondsPerMove + 2 * HOLD_SECONDS;
}

/** Slow start, slow end (no jerk when the camera starts or stops). */
export const easeInOut = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * t);

/**
 * Smooth camera movement through the views (Catmull-Rom curves through positions and look
 * targets). Each move takes the same time; the whole path eases in and out.
 */
export function createCameraPath(
  views: Pick<CameraView, 'mode' | 'position' | 'target' | 'fovDeg'>[],
  secondsPerMove: number,
): (seconds: number) => CameraState {
  if (views.length < 2) throw new Error('A camera path needs at least two views.');
  const toCurve = (points: [number, number, number][]) =>
    new CatmullRomCurve3(
      points.map((point) => new Vector3(...point)),
      false,
      'centripetal',
    );
  const positions = toCurve(views.map((view) => view.position));
  const targets = toCurve(views.map((view) => view.target));
  const moveSeconds = (views.length - 1) * secondsPerMove;
  const mode = views[0]!.mode;

  return (seconds) => {
    const linear = Math.min(1, Math.max(0, (seconds - HOLD_SECONDS) / moveSeconds));
    const u = easeInOut(linear);
    // Field of view: straight blend within the current move.
    const along = u * (views.length - 1);
    const index = Math.min(views.length - 2, Math.floor(along));
    const local = along - index;
    const fovDeg = views[index]!.fovDeg * (1 - local) + views[index + 1]!.fovDeg * local;
    return {
      mode,
      position: positions.getPoint(u).toArray(),
      target: targets.getPoint(u).toArray(),
      fovDeg,
    };
  };
}

export type VideoPart =
  | { kind: 'intro'; cardAlpha: 1 }
  | { kind: 'path'; pathSeconds: number; cardAlpha: number; card: 'intro' | 'outro' | null }
  | { kind: 'outro'; cardAlpha: 1 };

/** Whole video: optional intro card, camera path, optional outro card. */
export function videoTimeline(path: number, intro: boolean, outro: boolean) {
  const introSeconds = intro ? INTRO_SECONDS : 0;
  const outroSeconds = outro ? OUTRO_SECONDS : 0;
  const total = introSeconds + path + outroSeconds;

  /** What to show at a moment of the video; cards fade into and out of the room. */
  const at = (seconds: number): VideoPart => {
    if (seconds < introSeconds) return { kind: 'intro', cardAlpha: 1 };
    const inPath = seconds - introSeconds;
    if (inPath < path) {
      if (intro && inPath < FADE_SECONDS) {
        return {
          kind: 'path',
          pathSeconds: inPath,
          card: 'intro',
          cardAlpha: 1 - inPath / FADE_SECONDS,
        };
      }
      if (outro && inPath > path - FADE_SECONDS) {
        return {
          kind: 'path',
          pathSeconds: inPath,
          card: 'outro',
          cardAlpha: (inPath - (path - FADE_SECONDS)) / FADE_SECONDS,
        };
      }
      return { kind: 'path', pathSeconds: inPath, card: null, cardAlpha: 0 };
    }
    return outro
      ? { kind: 'outro', cardAlpha: 1 }
      : { kind: 'path', pathSeconds: path, card: null, cardAlpha: 0 };
  };

  return { total, at };
}

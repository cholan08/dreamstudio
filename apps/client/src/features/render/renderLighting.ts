import { Box3, RectAreaLight, type Mesh, type Object3D, type Scene } from 'three';
import type { ImportedPartInfo } from '@dreamstudio/shared';
import { isVisibleInScene } from '../editor/sceneModel';
import { acesFilmic, type Vec3 } from './whiteBalance';

/**
 * Brightness of the room light per unit of environment brightness. The live view's studio light
 * reaches every surface; in a closed room the path tracer only gets light through openings, so
 * this soft panel under the ceiling stands in for it. Tune by eye.
 */
export const ROOM_LIGHT_RADIANCE = 1.5;

/**
 * Auto brightness: target log-average brightness (linear) when the live view cannot be measured,
 * the most it may brighten, and — when it matches the live view — the most it may darken.
 */
const AUTO_EXPOSURE_TARGET = 0.16;
export const MAX_AUTO_EXPOSURE_BOOST = 16;
export const MAX_AUTO_EXPOSURE_CUT = 8;

/** Is `object` inside a false ceiling from the Ceiling tool (group with `itemRef.kind` ceiling)? */
function inFalseCeiling(object: Object3D): boolean {
  for (let current: Object3D | null = object; current; current = current.parent) {
    if ((current.userData.itemRef as { kind?: string } | undefined)?.kind === 'ceiling') {
      return true;
    }
  }
  return false;
}

/**
 * Box around everything that closes the room at the top, or null: the visible ceiling parts of
 * the design (Cabinet Vision category CEIL) and false ceilings from the Ceiling tool (their
 * boards; the cove's glowing strip is live-view only). The tool's ceilings are in the scene only
 * while they are shown (Walk mode).
 */
export function visibleCeilingBox(scene: Scene): Box3 | null {
  const box = new Box3();
  scene.traverse((object: Object3D) => {
    if (!isVisibleInScene(object)) return;
    const info = object.userData as Partial<ImportedPartInfo>;
    if (info.kind === 'part' && info.category === 'CEIL') {
      box.union(new Box3().setFromObject(object));
    } else if ((object as Mesh).isMesh && !object.userData.liveOnly && inFalseCeiling(object)) {
      box.union(new Box3().setFromObject(object));
    }
  });
  return box.isEmpty() ? null : box;
}

/**
 * Adds a soft light panel just under a visible ceiling (the lowest part of it), shining down,
 * unseen by the camera. Returns the function that removes it again (it never reaches the live
 * view).
 */
export function addRoomLight(scene: Scene): () => void {
  const ceiling = visibleCeilingBox(scene);
  if (!ceiling) return () => {};
  const width = (ceiling.max.x - ceiling.min.x) * 0.9;
  const depth = (ceiling.max.z - ceiling.min.z) * 0.9;
  if (width <= 0.1 || depth <= 0.1) return () => {};

  const light = new RectAreaLight(
    0xffffff,
    ROOM_LIGHT_RADIANCE * (scene.environmentIntensity ?? 1),
    width,
    depth,
  );
  light.name = 'photoreal-room-light';
  light.position.set(
    (ceiling.min.x + ceiling.max.x) / 2,
    ceiling.min.y - 0.01,
    (ceiling.min.z + ceiling.max.z) / 2,
  );
  light.rotation.x = -Math.PI / 2; // shine down
  light.visibleToCameraRays = false;
  scene.add(light);
  light.updateMatrixWorld();
  return () => {
    scene.remove(light);
    light.dispose();
  };
}

const toLinear = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Log-average brightness (linear 0–1) of RGBA pixels; robust against a few bright windows. */
export function logAverageLuminance(rgba: ArrayLike<number>): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i + 2 < rgba.length; i += 4) {
    const luminance =
      0.2126 * toLinear(rgba[i]!) +
      0.7152 * toLinear(rgba[i + 1]!) +
      0.0722 * toLinear(rgba[i + 2]!);
    sum += Math.log(luminance + 1e-4);
    count++;
  }
  return count ? Math.exp(sum / count) : 0;
}

/**
 * The same measure for the live view: linear scene pixels (RGBA floats), tone mapped as the
 * designer sees them (ACES, live exposure). The target for auto brightness.
 */
export function logAverageToneMapped(rgba: ArrayLike<number>, exposure: number): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i + 2 < rgba.length; i += 4) {
    const pixel: Vec3 = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!];
    if (!pixel.every(Number.isFinite)) continue;
    const [r, g, b] = acesFilmic(pixel, exposure);
    sum += Math.log(0.2126 * r + 0.7152 * g + 0.0722 * b + 1e-4);
    count++;
  }
  return count ? Math.exp(sum / count) : 0;
}

/**
 * Next exposure for auto brightness, a damped step toward the target brightness.
 * - With the live view's brightness (`live`): lighter or darker until the image matches it — a
 *   path tracer lets light bounce, so rooms lit by lamps come out brighter than the live view,
 *   and closed rooms lit by daylight darker. Between 1/MAX_AUTO_EXPOSURE_CUT and
 *   MAX_AUTO_EXPOSURE_BOOST times the designer's exposure (`base`).
 * - Without it: only brightens a dark image toward a fixed target, at most MAX_AUTO_EXPOSURE_BOOST.
 */
export function autoExposureStep(
  current: number,
  measured: number,
  base: number,
  live: number | null = null,
): number {
  if (!(measured > 0)) return current;
  const target = live !== null && live > 0 ? live : null;
  const factor = Math.min(4, Math.max(0.5, ((target ?? AUTO_EXPOSURE_TARGET) / measured) ** 0.8));
  const lowest = target === null ? base : base / MAX_AUTO_EXPOSURE_CUT;
  return Math.min(base * MAX_AUTO_EXPOSURE_BOOST, Math.max(lowest, current * factor));
}

import { Box3, RectAreaLight, type Object3D, type Scene } from 'three';
import type { ImportedPartInfo } from '@dreamstudio/shared';
import { isVisibleInScene } from '../editor/sceneModel';

/**
 * Brightness of the room light per unit of environment brightness. The live view's studio light
 * reaches every surface; in a closed room the path tracer only gets light through openings, so
 * this soft panel under the ceiling stands in for it. Tune by eye.
 */
export const ROOM_LIGHT_RADIANCE = 1.5;

/** Auto brightness: target log-average brightness (linear) and the most it may brighten. */
const AUTO_EXPOSURE_TARGET = 0.16;
export const MAX_AUTO_EXPOSURE_BOOST = 16;

/** Box around the visible ceiling parts (Cabinet Vision category CEIL), or null. */
export function visibleCeilingBox(scene: Scene): Box3 | null {
  const box = new Box3();
  scene.traverse((object: Object3D) => {
    const info = object.userData as Partial<ImportedPartInfo>;
    if (info.kind === 'part' && info.category === 'CEIL' && isVisibleInScene(object)) {
      box.union(new Box3().setFromObject(object));
    }
  });
  return box.isEmpty() ? null : box;
}

/**
 * Adds a soft light panel just under a visible ceiling, shining down, unseen by the camera.
 * Returns the function that removes it again (it never reaches the live view).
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
 * Next exposure for auto brightness: moves toward the target, only ever brightens the
 * designer's own exposure (`base`), and at most MAX_AUTO_EXPOSURE_BOOST times.
 */
export function autoExposureStep(current: number, measured: number, base: number): number {
  if (!(measured > 0)) return current;
  const factor = Math.min(4, Math.max(0.5, (AUTO_EXPOSURE_TARGET / measured) ** 0.8));
  return Math.min(base * MAX_AUTO_EXPOSURE_BOOST, Math.max(base, current * factor));
}

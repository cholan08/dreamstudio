import type { PlacedObject } from '@dreamstudio/shared';

type Vec3 = [number, number, number];

/** Rotating with the handle snaps to this step. */
export const ROTATION_SNAP_DEG = 15;
/** Surfaces at most this steep count as "on top" (counter, table, floor): normal.y ≥ cos 45°. */
const UPWARD_NORMAL_Y = 0.7;
/** When clicking a wall, the object goes this far in front of it (toward the camera). */
/** How far from a clicked wall a placed object stands. */
export const WALL_GAP_M = 0.3;

export interface PlacementHit {
  point: Vec3;
  /** Y part of the hit surface's world normal (1 = facing straight up). */
  normalY: number;
}

/**
 * Where a clicked object goes: on top of the clicked surface if it faces up (floor, counter,
 * table), in front of a clicked wall on the floor, or where the click ray meets the floor.
 */
export function placementPoint(
  hit: PlacementHit | null,
  ray: { origin: Vec3; direction: Vec3 },
  floorY: number,
): Vec3 | null {
  if (hit && hit.normalY >= UPWARD_NORMAL_Y) return hit.point;
  if (hit) {
    const [dx, , dz] = ray.direction;
    const length = Math.hypot(dx, dz) || 1;
    return [
      hit.point[0] - (dx / length) * WALL_GAP_M,
      floorY,
      hit.point[2] - (dz / length) * WALL_GAP_M,
    ];
  }
  const [ox, oy, oz] = ray.origin;
  const [dx, dy, dz] = ray.direction;
  if (dy > -1e-6) return null; // looking up or level: the ray never meets the floor
  const t = (floorY - oy) / dy;
  if (t < 0) return null;
  return [ox + dx * t, floorY, oz + dz * t];
}

/** Angle in degrees, kept between -180 and 180. */
export function normalizeDeg(deg: number): number {
  const value = ((((deg + 180) % 360) + 360) % 360) - 180;
  return value === -180 ? 180 : value;
}

/** Position for a copy: right next to the original, along its own width. */
export function duplicatePosition(object: PlacedObject, widthM: number): Vec3 {
  const angle = (object.rotationYDeg * Math.PI) / 180;
  const step = Math.max(widthM, 0.1) + 0.05;
  const [x, y, z] = object.position;
  return [x + Math.cos(angle) * step, y, z - Math.sin(angle) * step];
}

export const newObjectId = (): string => crypto.randomUUID();

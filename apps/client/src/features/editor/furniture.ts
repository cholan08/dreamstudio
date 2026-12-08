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

/** What `freeFloorSpot` needs of the room (plain `ModelInfo` fields). */
export interface FloorRoom {
  parts: Record<
    string,
    {
      category: string;
      hiddenByDefault: boolean;
      boundsMin: Vec3;
      boundsMax: Vec3;
      unitId?: string | null;
    }
  >;
  roomMin: Vec3;
  roomMax: Vec3;
  interiorMin?: Vec3;
  interiorMax?: Vec3;
  floorY: number;
}

interface Rect {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

/** Keep this much space around a placed piece. */
const CLEARANCE_M = 0.1;
/** Parts starting this far above the floor (wall units, shelves) do not block the floor. */
const STANDING_M = 1.0;
const GRID_M = 0.1;

/**
 * A free place on the floor for a new piece (footprint `sizeM` = width × depth, metres): inside
 * the walls, away from cabinets, appliances and other furniture, as near the middle of the room
 * as possible. Null when nothing fits. Used by the design assistant ("add a plant").
 */
export function freeFloorSpot(
  room: FloorRoom,
  placed: { position: Vec3; sizeM: [number, number] }[],
  sizeM: [number, number],
): Vec3 | null {
  const min = room.interiorMin ?? room.roomMin;
  const max = room.interiorMax ?? room.roomMax;

  // Cabinets as whole boxes (one per unit), other standing parts one by one.
  const boxes = new Map<string, Rect>();
  for (const [key, part] of Object.entries(room.parts)) {
    if (part.hiddenByDefault || ['WALL', 'FLOOR', 'CEIL'].includes(part.category)) continue;
    if (part.boundsMin[1] > room.floorY + STANDING_M) continue;
    const id = part.unitId ?? key;
    const box = boxes.get(id);
    boxes.set(id, {
      minX: Math.min(box?.minX ?? Infinity, part.boundsMin[0]),
      minZ: Math.min(box?.minZ ?? Infinity, part.boundsMin[2]),
      maxX: Math.max(box?.maxX ?? -Infinity, part.boundsMax[0]),
      maxZ: Math.max(box?.maxZ ?? -Infinity, part.boundsMax[2]),
    });
  }
  const obstacles = [...boxes.values()];
  for (const object of placed) {
    // Turned pieces: their widest side in every direction.
    const half = Math.max(object.sizeM[0], object.sizeM[1]) / 2;
    const [x, , z] = object.position;
    obstacles.push({ minX: x - half, minZ: z - half, maxX: x + half, maxZ: z + half });
  }

  const halfW = sizeM[0] / 2 + CLEARANCE_M;
  const halfD = sizeM[1] / 2 + CLEARANCE_M;
  const fromX = min[0] + halfW;
  const toX = max[0] - halfW;
  const fromZ = min[2] + halfD;
  const toZ = max[2] - halfD;
  if (fromX > toX || fromZ > toZ) return null;
  const middleX = (min[0] + max[0]) / 2;
  const middleZ = (min[2] + max[2]) / 2;

  let best: Vec3 | null = null;
  let bestDistance = Infinity;
  for (let x = fromX; x <= toX + 1e-9; x += GRID_M) {
    for (let z = fromZ; z <= toZ + 1e-9; z += GRID_M) {
      const distance = (x - middleX) ** 2 + (z - middleZ) ** 2;
      if (distance >= bestDistance) continue;
      const free = obstacles.every(
        (box) =>
          x + halfW <= box.minX ||
          x - halfW >= box.maxX ||
          z + halfD <= box.minZ ||
          z - halfD >= box.maxZ,
      );
      if (free) {
        best = [x, room.floorY, z];
        bestDistance = distance;
      }
    }
  }
  return best;
}

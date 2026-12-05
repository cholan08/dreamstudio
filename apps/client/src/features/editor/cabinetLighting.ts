import type { CeilingFeature, LedStrip, SceneLight } from '@dreamstudio/shared';
import type { ModelInfo, PartInfo, UnitInfo } from './editorStore';
import { ceilingGrid, type Vec3 } from './lighting';
import { mountHeightAt, newLightId } from './lightFixtures';

export type CabinetLightKind = 'under' | 'toe' | 'inside' | 'top';

/** Brightness per metre of each kind (typical LED tape for that job). */
const LUMENS_PER_M: Record<CabinetLightKind, number> = {
  under: 600,
  toe: 300,
  inside: 300,
  top: 400,
};

interface Box {
  min: Vec3;
  max: Vec3;
}

const isDoor = (part: PartInfo) => part.type === 'Door' && !part.hardware;

function boxOf(parts: PartInfo[]): Box | null {
  const real = parts.filter((part) => !part.hiddenByDefault && part.sizeMm.some((v) => v > 0));
  if (real.length === 0) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const part of real) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, part.boundsMin[i]!);
      max[i] = Math.max(max[i]!, part.boundsMax[i]!);
    }
  }
  return { min, max };
}

/** Units of a kind of cabinet: wall units (`Upper`) or floor units (`Base`, `Tall`). */
export function unitsOfType(model: ModelInfo, types: string[]): UnitInfo[] {
  return Object.values(model.units ?? {}).filter((unit) => unit.type && types.includes(unit.type));
}

/**
 * An LED strip for one cabinet: along its long side, near the front (the side its doors are
 * on, else the side facing the middle of the room).
 * - under: below the cabinet, shining down onto the counter
 * - top: on top of a wall unit, shining up
 * - inside: under the cabinet's top, inside, shining down
 * - toe: under the doors' bottom edge, in the toe-kick, shining down onto the floor
 */
export function stripForUnit(
  model: ModelInfo,
  unit: UnitInfo,
  kind: CabinetLightKind,
): LedStrip | null {
  const parts = unit.partKeys
    .map((key) => model.parts[key])
    .filter((part): part is PartInfo => Boolean(part));
  const body = boxOf(parts.filter((part) => !isDoor(part) && !part.hardware));
  if (!body) return null;
  const doors = boxOf(parts.filter(isDoor));
  const size: Vec3 = [
    body.max[0] - body.min[0],
    body.max[1] - body.min[1],
    body.max[2] - body.min[2],
  ];
  const center: Vec3 = [
    (body.min[0] + body.max[0]) / 2,
    (body.min[1] + body.max[1]) / 2,
    (body.min[2] + body.max[2]) / 2,
  ];
  const along = size[0] >= size[2] ? 0 : 2; // long side
  const across = along === 0 ? 2 : 0; // depth
  const roomCenter = (model.roomMin[across] + model.roomMax[across]) / 2;
  const doorSide = doors ? (doors.min[across] + doors.max[across]) / 2 - center[across] : 0;
  const front =
    Math.abs(doorSide) > 0.005 ? Math.sign(doorSide) : Math.sign(roomCenter - center[across]) || 1;
  const depth = size[across];
  const lengthM = Math.max(0.1, size[along] - (kind === 'inside' ? 0.1 : 0.05));

  const position: Vec3 = [...center];
  switch (kind) {
    case 'under':
      position[1] = body.min[1] - 0.005;
      position[across] = center[across] + front * Math.max(0, depth / 2 - 0.06);
      break;
    case 'top':
      position[1] = body.max[1] + 0.01;
      position[across] = center[across] + front * Math.max(0, depth / 2 - 0.05);
      break;
    case 'inside':
      position[1] = body.max[1] - 0.03;
      position[across] = center[across] + front * Math.max(0, depth / 2 - 0.08);
      break;
    case 'toe': {
      // Just under the doors' bottom edge, a little behind their front face.
      const bottom = doors ? doors.min[1] : body.min[1] + 0.1;
      const face = doors
        ? front > 0
          ? doors.max[across]
          : doors.min[across]
        : center[across] + (front * depth) / 2;
      position[1] = bottom - 0.005;
      position[across] = face - front * 0.03;
      break;
    }
  }
  return {
    id: newLightId(),
    type: 'led',
    position,
    rotationYDeg: along === 0 ? 0 : 90,
    lengthM,
    lumensPerM: LUMENS_PER_M[kind],
    temperatureK: 3000,
    kind,
  };
}

/** Strips for every unit of the right kind (or for the given units, e.g. the selected ones). */
export function cabinetStrips(
  model: ModelInfo,
  kind: CabinetLightKind,
  units?: UnitInfo[],
): LedStrip[] {
  const list =
    units ??
    unitsOfType(
      model,
      kind === 'toe' ? ['Base', 'Tall'] : kind === 'inside' ? ['Upper', 'Base', 'Tall'] : ['Upper'],
    );
  return list
    .map((unit) => stripForUnit(model, unit, kind))
    .filter((strip): strip is LedStrip => strip !== null);
}

/** Units (cabinets) the selected parts belong to. */
export function unitsOfParts(model: ModelInfo, keys: string[]): UnitInfo[] {
  const ids = new Set(keys.map((key) => model.parts[key]?.unitId).filter(Boolean) as string[]);
  return [...ids].map((id) => model.units?.[id]).filter((unit): unit is UnitInfo => Boolean(unit));
}

/**
 * A good starting layout for the room: downlights about 1.5 m apart (under false ceilings
 * where there are some), LED under every wall unit, toe-kick LED under every base unit.
 */
export function autoLighting(model: ModelInfo, ceilings: CeilingFeature[]): SceneLight[] {
  const min = model.interiorMin ?? model.roomMin;
  const max = model.interiorMax ?? model.roomMax;
  const downlights = ceilingGrid(min, max, model.ceilingY).map((light) => {
    const [x, , z] = light.position;
    return {
      ...light,
      position: [x, mountHeightAt(x, z, model.ceilingY, ceilings) - 0.002, z] as Vec3,
      style: 'round' as const,
    };
  });
  return [...downlights, ...cabinetStrips(model, 'under'), ...cabinetStrips(model, 'toe')];
}

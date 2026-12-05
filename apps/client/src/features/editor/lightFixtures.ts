import type { CeilingFeature, PendantLight, SceneLight } from '@dreamstudio/shared';
import type { Vec3 } from './lighting';

/** Lights designers place by clicking, like furniture. */
export type LightTemplate =
  'round' | 'square' | 'surface' | 'track' | 'pendant' | 'wall' | 'floor-lamp' | 'table-lamp';

export const LIGHT_TEMPLATES: {
  id: LightTemplate;
  name: string;
  description: string;
  /** Where it goes when placed. */
  mount: 'ceiling' | 'wall' | 'floor' | 'surface';
}[] = [
  {
    id: 'round',
    name: 'Round downlight',
    description: 'Recessed in the ceiling',
    mount: 'ceiling',
  },
  {
    id: 'square',
    name: 'Square downlight',
    description: 'Recessed, square trim',
    mount: 'ceiling',
  },
  { id: 'surface', name: 'Surface spot', description: 'Can on the ceiling', mount: 'ceiling' },
  { id: 'track', name: 'Track spots', description: 'Rail with spots', mount: 'ceiling' },
  { id: 'pendant', name: 'Pendant', description: 'Over an island or table', mount: 'ceiling' },
  { id: 'wall', name: 'Wall light', description: 'Up and down beams', mount: 'wall' },
  { id: 'floor-lamp', name: 'Floor lamp', description: 'Fabric shade', mount: 'floor' },
  { id: 'table-lamp', name: 'Table lamp', description: 'On a table or counter', mount: 'surface' },
];

export const lightTemplate = (template: LightTemplate) =>
  LIGHT_TEMPLATES.find((item) => item.id === template) ?? LIGHT_TEMPLATES[0]!;

export const newLightId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `light-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Height of a pendant's shade (its position is the shade's top centre). */
export function shadeHeight(pendant: Pick<PendantLight, 'style' | 'sizeM'>): number {
  switch (pendant.style) {
    case 'dome':
      return pendant.sizeM * 0.5;
    case 'globe':
      return pendant.sizeM;
    case 'cone':
      return pendant.sizeM * 0.6;
    case 'drum':
      return pendant.sizeM * 0.55;
  }
}

/** Default height of a pendant's shade bottom above the floor (over a counter or table). */
export const PENDANT_BOTTOM_M = 1.65;

/**
 * How high a ceiling-mounted light sits at (x, z): under a false ceiling's lowered part, or at
 * the room's ceiling. Uses the false ceilings' shapes (border / tray middles are higher).
 */
export function mountHeightAt(
  x: number,
  z: number,
  ceilingY: number,
  ceilings: CeilingFeature[],
): number {
  let height = ceilingY;
  for (const ceiling of ceilings) {
    const angle = (ceiling.rotationYDeg * Math.PI) / 180;
    const dx = x - ceiling.center[0];
    const dz = z - ceiling.center[1];
    // Into the ceiling's own frame (it is turned around the vertical axis).
    const lx = dx * Math.cos(angle) - dz * Math.sin(angle);
    const lz = dx * Math.sin(angle) + dz * Math.cos(angle);
    const halfW = ceiling.widthM / 2;
    const halfD = ceiling.depthM / 2;
    if (Math.abs(lx) > halfW || Math.abs(lz) > halfD) continue;
    const border = Math.min(ceiling.borderM, Math.min(halfW, halfD) - 0.05);
    const inBorder = Math.abs(lx) > halfW - border || Math.abs(lz) > halfD - border;
    let here = ceilingY - ceiling.dropM;
    if (ceiling.template === 'border' && !inBorder) here = ceilingY;
    if (ceiling.template === 'tray' && !inBorder) {
      // Same inner step as `ceilingBoards` (none when it would be 5 cm or less).
      const inner = Math.min(border * 0.6, Math.min(halfW, halfD) - border - 0.05);
      const inInner =
        inner > 0.05 &&
        (Math.abs(lx) > halfW - border - inner || Math.abs(lz) > halfD - border - inner);
      here = inInner ? ceilingY - ceiling.dropM / 2 : ceilingY;
    }
    height = Math.min(height, here);
  }
  return height;
}

/**
 * A new light from a template. `point` = where it was placed: on the ceiling (x, mount height,
 * z), the wall (room side, with `normal` into the room), the floor or a table top.
 */
export function makeLight(
  template: LightTemplate,
  point: Vec3,
  options: { floorY: number; normal?: Vec3 },
): SceneLight {
  const id = newLightId();
  const [x, y, z] = point;
  switch (template) {
    case 'round':
    case 'square':
    case 'surface':
      return {
        id,
        type: 'ceiling',
        position: [x, y - 0.002, z],
        lumens: template === 'surface' ? 600 : 800,
        temperatureK: 3000,
        beamAngleDeg: template === 'surface' ? 36 : 60,
        style: template,
      };
    case 'track':
      return {
        id,
        type: 'track',
        position: [x, y - 0.002, z],
        rotationYDeg: 0,
        lengthM: 1.2,
        spots: 3,
        lumens: 500,
        temperatureK: 3000,
        beamAngleDeg: 36,
        tiltDeg: 20,
      };
    case 'pendant': {
      const pendant = { style: 'dome' as const, sizeM: 0.35 };
      // Shade bottom about 1.65 m above the floor, never above the ceiling.
      const top = Math.min(y - 0.2, options.floorY + PENDANT_BOTTOM_M + shadeHeight(pendant));
      return {
        id,
        type: 'pendant',
        position: [x, top, z],
        ...pendant,
        lumens: 900,
        temperatureK: 2700,
        shade: '#1f1f1f',
      };
    }
    case 'wall': {
      const [nx, , nz] = options.normal ?? [0, 0, 1];
      const length = Math.hypot(nx, nz) || 1;
      const height = Math.min(options.floorY + 2.4, Math.max(options.floorY + 1.2, y));
      return {
        id,
        type: 'wall',
        position: [x + (nx / length) * 0.04, height, z + (nz / length) * 0.04],
        rotationYDeg:
          Math.round(((Math.atan2(nx / length, nz / length) * 180) / Math.PI) * 10) / 10,
        style: 'updown',
        lumens: 500,
        temperatureK: 2700,
      };
    }
    case 'floor-lamp':
    case 'table-lamp':
      return {
        id,
        type: 'lamp',
        position: point,
        style: template === 'floor-lamp' ? 'floor' : 'table',
        lumens: template === 'floor-lamp' ? 1200 : 600,
        temperatureK: 2700,
        shade: '#efe6d6',
      };
  }
}

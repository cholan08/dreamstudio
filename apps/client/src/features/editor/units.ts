/**
 * Cabinets ("units") and doors in an imported Cabinet Vision design.
 *
 * Cabinet Vision names parts `N_<CATEGORY>-<id>_<Type>_<Kind>_…`: `Base_Cabinet` (body),
 * `Base_Cabinet_Widget` (hardware such as handles), `Door_Door`, `Top_CounterTop`, `Wall_Wall`…
 * Its assemblies nest Room → Wall → wall run → cabinet → (body, shelves, doors). A door group
 * holds the door panel, its edge banding and its handle. Rules found on the sample kitchen;
 * other exports may differ, so everything here falls back gracefully (no units / no doors).
 */

type Vec3 = [number, number, number];

export interface NameInfo {
  category: string;
  /** `Base`, `Upper`, `Tall`, `Door`, `Top`, `Wall`… */
  type: string | null;
  /** `Cabinet`, `Door`, `CounterTop`, `Appliance`… */
  kind: string | null;
  /** Hardware: handles, knobs, hinges (`_Widget_`). */
  hardware: boolean;
}

const NAME = /^N_(.+?)-([^_]+)(?:_([^_]+))?(?:_([^_]+))?/;

export function parseCvName(name: string): NameInfo {
  const match = NAME.exec(name);
  if (!match) return { category: 'UNKNOWN', type: null, kind: null, hardware: false };
  return {
    category: match[1] ?? 'UNKNOWN',
    type: match[3] ?? null,
    kind: match[4] ?? null,
    hardware: /_Widget(_|$)/i.test(name),
  };
}

/** Room structure: walls, floor, ceiling. */
const STRUCTURE_CATEGORIES = new Set(['WALL', 'FLOOR', 'CEIL']);
const isStructure = (part: UnitPart) =>
  STRUCTURE_CATEGORIES.has(part.category) ||
  part.type === 'Wall' ||
  part.type === 'Floor' ||
  part.type === 'Ceiling';
const isDoorPart = (part: UnitPart) => part.type === 'Door' && !part.hardware;

export interface UnitPart {
  key: string;
  category: string;
  type: string | null;
  hardware: boolean;
  /** Assembly IDs from the outermost to the one holding the part. */
  path: string[];
  /**
   * Manufacturing detail (drill holes, bores). Belongs to its unit, but never decides what a
   * unit or door is — there are many of them (the sample kitchen: over 1,000 "Molding" holes).
   */
  hidden?: boolean;
}

export interface UnitAnalysis {
  /** Unit (assembly ID) → its parts. */
  units: Map<string, string[]>;
  /** Unit → kind of cabinet from its body parts (`Base`, `Upper`, `Tall`…). */
  unitTypes: Map<string, string | null>;
  /** Door group (assembly ID) → its parts (panel, banding, handle). */
  doors: Map<string, string[]>;
  unitOf: Map<string, string>;
  doorOf: Map<string, string>;
}

/**
 * Units are found two levels below the assembly that holds a wall (Wall → wall run → unit);
 * parts outside walls use two levels below the top assembly. Room structure is no unit.
 */
export function analyzeUnits(parts: UnitPart[]): UnitAnalysis {
  // Assemblies that directly hold a wall / floor / ceiling part.
  const structureAssemblies = new Set<string>();
  for (const part of parts) {
    const holder = part.path[part.path.length - 1];
    if (holder && isStructure(part)) structureAssemblies.add(holder);
  }

  const units = new Map<string, string[]>();
  const unitOf = new Map<string, string>();
  for (const part of parts) {
    if (isStructure(part) || part.path.length === 0) continue;
    let base = -1;
    for (let i = part.path.length - 1; i >= 0; i--) {
      if (structureAssemblies.has(part.path[i]!)) {
        base = i;
        break;
      }
    }
    const index = Math.min(base + 2, part.path.length - 1);
    const unitId = part.path[Math.max(index, 0)]!;
    unitOf.set(part.key, unitId);
    const list = units.get(unitId);
    if (list) list.push(part.key);
    else units.set(unitId, [part.key]);
  }

  // A unit's kind: the most common type among its body parts.
  const byKey = new Map(parts.map((part) => [part.key, part]));
  const unitTypes = new Map<string, string | null>();
  for (const [unitId, keys] of units) {
    const counts = new Map<string, number>();
    for (const key of keys) {
      const part = byKey.get(key);
      if (!part?.type || part.hidden || isDoorPart(part) || part.hardware) continue;
      counts.set(part.type, (counts.get(part.type) ?? 0) + 1);
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    unitTypes.set(unitId, best ? best[0] : null);
  }

  // Doors: a "panel assembly" directly holds door parts while its parent does not. A door
  // group is the highest assembly above it that holds just this panel plus hardware.
  const directDoorHolders = new Set<string>();
  for (const part of parts) {
    const holder = part.path[part.path.length - 1];
    if (holder && isDoorPart(part) && !part.hidden) directDoorHolders.add(holder);
  }
  const panelOf = (part: UnitPart): { panel: string; depth: number } | null => {
    for (let i = 0; i < part.path.length; i++) {
      if (directDoorHolders.has(part.path[i]!)) return { panel: part.path[i]!, depth: i };
    }
    return null;
  };
  // For every assembly: the panels below it and whether it holds anything but doors / hardware.
  const panelsBelow = new Map<string, Set<string>>();
  const mixed = new Set<string>();
  for (const part of parts) {
    if (part.hidden) continue;
    const found = isDoorPart(part) ? panelOf(part) : null;
    for (const id of part.path) {
      if (found) {
        let set = panelsBelow.get(id);
        if (!set) panelsBelow.set(id, (set = new Set()));
        set.add(found.panel);
      }
      if (!isDoorPart(part) && !part.hardware) mixed.add(id);
    }
  }

  const doors = new Map<string, string[]>();
  const doorOf = new Map<string, string>();
  const doorForPanel = new Map<string, string>();
  for (const part of parts) {
    if (!isDoorPart(part) || part.hidden) continue;
    const found = panelOf(part);
    if (!found || doorForPanel.has(found.panel)) continue;
    let door = found.panel;
    for (let i = found.depth - 1; i >= 0; i--) {
      const id = part.path[i]!;
      if (mixed.has(id) || (panelsBelow.get(id)?.size ?? 0) !== 1) break;
      door = id;
    }
    doorForPanel.set(found.panel, door);
  }
  for (const part of parts) {
    for (const door of doorForPanel.values()) {
      if (part.path.includes(door)) {
        doorOf.set(part.key, door);
        const list = doors.get(door);
        if (list) list.push(part.key);
        else doors.set(door, [part.key]);
        break;
      }
    }
  }

  return { units, unitTypes, doors, unitOf, doorOf };
}

export interface Box {
  min: Vec3;
  max: Vec3;
}

export const boxOf = (boxes: Box[]): Box | null => {
  if (boxes.length === 0) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const box of boxes) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, box.min[i]!);
      max[i] = Math.max(max[i]!, box.max[i]!);
    }
  }
  return { min, max };
};

/**
 * How a door opens: `swing` turns around a vertical hinge edge, `flap` lifts around its top
 * edge, `slide` pulls straight out (drawer). Angles in radians around `axis` through `pivot`.
 */
export interface DoorMotion {
  type: 'swing' | 'flap' | 'slide';
  pivot: Vec3;
  axis: Vec3;
  /** Turn when open (swing, flap). */
  angle: number;
  /** Pull-out when open (slide), metres. */
  offset: Vec3;
}

const OPEN_SWING = (100 * Math.PI) / 180;
const OPEN_FLAP = (80 * Math.PI) / 180;

/** Rotates v around the axis (unit vector) by angle (Rodrigues). */
function rotate(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const [x, y, z] = v;
  const [u, w, t] = axis;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = u * x + w * y + t * z;
  return [
    u * dot * (1 - c) + x * c + (-t * y + w * z) * s,
    w * dot * (1 - c) + y * c + (t * x - u * z) * s,
    t * dot * (1 - c) + z * c + (-w * x + u * y) * s,
  ];
}

/**
 * Works out the hinge from the door panel, its handle and its cabinet:
 * the hinge is on the side away from the handle; a handle in the middle at the bottom of a
 * wall cabinet means a lift-up flap, in the middle at the top of a base cabinet a drawer.
 * Without a handle, a door on the left half of its cabinet hinges left (and right on the right).
 * The door opens away from the cabinet's body (or towards the room centre).
 */
export function doorMotion(
  panel: Box,
  handle: Box | null,
  unit: Box | null,
  roomCenter: Vec3,
): DoorMotion {
  const size = [0, 1, 2].map((i) => panel.max[i]! - panel.min[i]!);
  const center = [0, 1, 2].map((i) => (panel.min[i]! + panel.max[i]!) / 2) as Vec3;
  // The thin horizontal side is the door's thickness; the other is its width.
  const normalAxis = size[0]! < size[2]! ? 0 : 2;
  const widthAxis = normalAxis === 0 ? 2 : 0;

  // Outward: away from the body, else towards the middle of the room.
  const reference = unit
    ? (unit.min[normalAxis]! + unit.max[normalAxis]!) / 2
    : center[normalAxis]! - (roomCenter[normalAxis]! - center[normalAxis]!);
  const outward = center[normalAxis]! >= reference ? 1 : -1;
  const outerFace = outward > 0 ? panel.max[normalAxis]! : panel.min[normalAxis]!;
  const normal: Vec3 = [0, 0, 0];
  normal[normalAxis] = outward;

  const width = size[widthAxis]!;
  const height = size[1]!;
  const handleCenter = handle
    ? ([0, 1, 2].map((i) => (handle.min[i]! + handle.max[i]!) / 2) as Vec3)
    : null;
  const across = handleCenter ? (handleCenter[widthAxis]! - center[widthAxis]!) / (width || 1) : 0;
  const up = handleCenter ? (handleCenter[1] - center[1]) / (height || 1) : 0;

  if (handleCenter && Math.abs(across) < 0.15) {
    const unitHeight = unit ? unit.max[1] - unit.min[1] : height;
    const inUpperHalfOfUnit = unit ? center[1] > (unit.min[1] + unit.max[1]) / 2 : false;
    if (up < -0.2 && (unitHeight < 1.2 || inUpperHalfOfUnit)) {
      // Handle at the bottom of a wall cabinet's door: a flap hinged at the top.
      const pivot: Vec3 = [...center];
      pivot[1] = panel.max[1];
      pivot[normalAxis] = outerFace;
      const axis: Vec3 = [0, 0, 0];
      axis[widthAxis] = 1;
      // Choose the turn that lifts the bottom edge outwards.
      const bottom: Vec3 = [0, -height, 0];
      const sign = rotate(bottom, axis, 0.1)[normalAxis]! * outward > 0 ? 1 : -1;
      return { type: 'flap', pivot, axis, angle: sign * OPEN_FLAP, offset: [0, 0, 0] };
    }
    if (up > 0.2 && height < width * 1.2) {
      // Handle at the top middle of a low, wide front: a drawer.
      const depth = unit ? unit.max[normalAxis]! - unit.min[normalAxis]! : 0.5;
      const offset: Vec3 = [0, 0, 0];
      offset[normalAxis] = outward * Math.min(0.45, Math.max(0.2, depth * 0.75));
      return { type: 'slide', pivot: center, axis: [0, 1, 0], angle: 0, offset };
    }
  }

  // Swing door: hinge on the side away from the handle.
  let hingeSide: 1 | -1;
  if (handleCenter && Math.abs(across) >= 0.15) hingeSide = across > 0 ? -1 : 1;
  else if (unit) {
    const unitMid = (unit.min[widthAxis]! + unit.max[widthAxis]!) / 2;
    hingeSide = center[widthAxis]! > unitMid + 0.01 ? 1 : -1;
  } else hingeSide = -1;
  const pivot: Vec3 = [...center];
  pivot[widthAxis] = hingeSide > 0 ? panel.max[widthAxis]! : panel.min[widthAxis]!;
  pivot[normalAxis] = outerFace;
  // Turn so the free edge swings outwards.
  const free: Vec3 = [0, 0, 0];
  free[widthAxis] = -hingeSide * width;
  const sign = rotate(free, [0, 1, 0], 0.1)[normalAxis]! * outward > 0 ? 1 : -1;
  return { type: 'swing', pivot, axis: [0, 1, 0], angle: sign * OPEN_SWING, offset: [0, 0, 0] };
}

/** Readable name of a unit kind. */
export const unitTypeLabel = (type: string | null | undefined): string => {
  switch (type) {
    case 'Base':
      return 'Base unit';
    case 'Upper':
      return 'Wall unit';
    case 'Tall':
      return 'Tall unit';
    case 'Appliance':
      return 'Appliance';
    case 'Top':
      return 'Countertop';
    case 'Molding':
      return 'Moulding';
    case null:
    case undefined:
      return 'Unit';
    default:
      return `${type} unit`;
  }
};

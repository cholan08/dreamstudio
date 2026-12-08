import type { CeilingFeature, CeilingTemplate, Surface } from '@dreamstudio/shared';
import { newObjectId } from './furniture';

type Vec3 = [number, number, number];

/** A board of a false ceiling: centre and size in the ceiling's own frame, metres. */
export interface CeilingBoard {
  center: Vec3;
  size: Vec3;
}

/** A hidden LED line (cove light) along an inner edge: centre, length, turn. */
export interface CoveLine {
  center: Vec3;
  lengthM: number;
  rotationYDeg: number;
}

/** A rectangle on the floor plan (x, z), metres. */
export interface PlanRect {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

/** Gypsum board thickness. */
const BOARD_M = 0.05;
/** Gap between a border's inner lip and the real ceiling, where the cove light shines out. */
const COVE_GAP_M = 0.12;
/** Ceilings closer than this only touch; they do not overlap. */
const TOUCH_M = 0.01;
/**
 * Where ceilings overlap, each later one hangs this much lower and is this much narrower on
 * every side, so no two surfaces share a plane (they would flicker in stripes).
 */
export const CEILING_LAYER_M = 0.002;
const DEG = Math.PI / 180;

export const CEILING_TEMPLATES: {
  id: CeilingTemplate;
  name: string;
  description: string;
}[] = [
  { id: 'flat', name: 'Flat false ceiling', description: 'One smooth board, lowered' },
  { id: 'border', name: 'Border with cove light', description: 'Lowered edge, glowing middle' },
  { id: 'tray', name: 'Two-step tray', description: 'Two levels stepping up' },
  { id: 'slats', name: 'Wooden slats', description: 'Slats with gaps, any area' },
];

export const ceilingTemplateName = (template: CeilingTemplate) =>
  CEILING_TEMPLATES.find((item) => item.id === template)?.name ?? template;

const WHITE: Surface = { type: 'color', color: '#f4f4f2', finish: 'matte' };
const WOOD: Surface = { type: 'color', color: '#8a5a3b', finish: 'satin' };

/** Flat, border and tray ceilings cover an area of the room; slats hang as a feature. */
export const isBoardCeiling = (template: CeilingTemplate) => template !== 'slats';
const hasCove = (template: CeilingTemplate) => template === 'border' || template === 'tray';

/** The look a template starts with. */
function templateLook(template: CeilingTemplate) {
  return {
    dropM: template === 'flat' ? 0.15 : template === 'slats' ? 0.18 : 0.3,
    borderM: template === 'slats' ? 0.045 : template === 'tray' ? 0.5 : 0.6,
    gapM: 0.06,
    surface: template === 'slats' ? WOOD : WHITE,
  };
}

const sameSurface = (a: Surface, b: Surface) =>
  a.type === 'color' && b.type === 'color'
    ? a.color.toLowerCase() === b.color.toLowerCase() && a.finish === b.finish
    : a.type === 'library' && b.type === 'library' && a.materialId === b.materialId;

/**
 * A new false ceiling at the clicked point. Board ceilings fill the given area (the room, or
 * its free part) and stay inside it; slats cover a feature area around the point.
 */
export function makeCeiling(
  template: CeilingTemplate,
  point: [number, number],
  roomMin: Vec3,
  roomMax: Vec3,
): CeilingFeature {
  const roomWidth = Math.max(0.5, roomMax[0] - roomMin[0] - 0.004);
  const roomDepth = Math.max(0.5, roomMax[2] - roomMin[2] - 0.004);
  const slats = template === 'slats';
  const widthM = slats ? Math.min(2.4, roomWidth) : roomWidth;
  const depthM = slats ? Math.min(1.8, roomDepth) : roomDepth;
  // Keep it inside the room.
  const clamp = (value: number, min: number, max: number, size: number) =>
    Math.min(Math.max(value, min + size / 2), max - size / 2);
  return {
    id: newObjectId(),
    template,
    center: [
      clamp(point[0], roomMin[0], roomMax[0], widthM),
      clamp(point[1], roomMin[2], roomMax[2], depthM),
    ],
    rotationYDeg: 0,
    widthM,
    depthM,
    ...templateLook(template),
    coveLight: {
      enabled: hasCove(template),
      lumensPerM: 500,
      temperatureK: 3000,
    },
  };
}

/**
 * The same ceiling in another template: the template's drop, border and gaps; place, size and
 * turn stay. The finish stays unless it was the old template's own, and the cove light keeps
 * its on / off choice between border and tray.
 */
export function withTemplate(ceiling: CeilingFeature, template: CeilingTemplate): CeilingFeature {
  if (ceiling.template === template) return ceiling;
  const look = templateLook(template);
  const ownFinish = sameSurface(ceiling.surface, templateLook(ceiling.template).surface);
  return {
    ...ceiling,
    template,
    dropM: look.dropM,
    borderM: look.borderM,
    gapM: look.gapM,
    surface: ownFinish ? look.surface : ceiling.surface,
    coveLight: {
      ...ceiling.coveLight,
      enabled:
        hasCove(ceiling.template) && hasCove(template)
          ? ceiling.coveLight.enabled
          : hasCove(template),
    },
  };
}

/** Is the floor-plan point (x, z) under the ceiling (inside its turned rectangle)? */
export function ceilingCovers(ceiling: CeilingFeature, point: [number, number]): boolean {
  const angle = ceiling.rotationYDeg * DEG;
  const dx = point[0] - ceiling.center[0];
  const dz = point[1] - ceiling.center[1];
  // Into the ceiling's own frame (the inverse of its turn about y).
  const localX = dx * Math.cos(angle) - dz * Math.sin(angle);
  const localZ = dx * Math.sin(angle) + dz * Math.cos(angle);
  return Math.abs(localX) <= ceiling.widthM / 2 && Math.abs(localZ) <= ceiling.depthM / 2;
}

/**
 * The ceiling a template clicked at a point should change instead of adding a second one on
 * top: the newest of the same kind (board / slats) covering the point.
 */
export function ceilingToChange(
  ceilings: CeilingFeature[],
  point: [number, number],
  template: CeilingTemplate,
): CeilingFeature | null {
  for (let i = ceilings.length - 1; i >= 0; i--) {
    const ceiling = ceilings[i]!;
    if (
      isBoardCeiling(ceiling.template) === isBoardCeiling(template) &&
      ceilingCovers(ceiling, point)
    ) {
      return ceiling;
    }
  }
  return null;
}

/** The floor-plan box a ceiling covers (around its turned rectangle). */
export function ceilingFootprint(ceiling: CeilingFeature): PlanRect {
  const angle = ceiling.rotationYDeg * DEG;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const halfX = (ceiling.widthM * cos + ceiling.depthM * sin) / 2;
  const halfZ = (ceiling.widthM * sin + ceiling.depthM * cos) / 2;
  const [x, z] = ceiling.center;
  return { minX: x - halfX, minZ: z - halfZ, maxX: x + halfX, maxZ: z + halfZ };
}

const overlap = (a: PlanRect, b: PlanRect) =>
  a.minX < b.maxX - TOUCH_M &&
  b.minX < a.maxX - TOUCH_M &&
  a.minZ < b.maxZ - TOUCH_M &&
  b.minZ < a.maxZ - TOUCH_M;

const areaOf = (rect: PlanRect) =>
  Math.max(0, rect.maxX - rect.minX) * Math.max(0, rect.maxZ - rect.minZ);

/**
 * The free part of the room around a point: the room minus what other board ceilings cover,
 * cut at their edges (keeping the larger side), so a new board ceiling fills the rest of the
 * room instead of hanging over them.
 */
export function freeArea(
  point: [number, number],
  room: PlanRect,
  ceilings: CeilingFeature[],
): PlanRect {
  let area = { ...room };
  for (const ceiling of ceilings) {
    if (!isBoardCeiling(ceiling.template)) continue;
    const taken = ceilingFootprint(ceiling);
    if (!overlap(area, taken)) continue;
    const options: PlanRect[] = [];
    if (taken.maxX <= point[0]) options.push({ ...area, minX: taken.maxX });
    if (taken.minX >= point[0]) options.push({ ...area, maxX: taken.minX });
    if (taken.maxZ <= point[1]) options.push({ ...area, minZ: taken.maxZ });
    if (taken.minZ >= point[1]) options.push({ ...area, maxZ: taken.minZ });
    if (options.length > 0) {
      area = options.reduce((best, option) => (areaOf(option) > areaOf(best) ? option : best));
    }
  }
  return area;
}

/**
 * A false ceiling of this template at a floor-plan spot: on a ceiling that is already there it
 * changes that one (never two on top of each other — their surfaces would flicker); otherwise a
 * new one, which for board ceilings fills only the part of the room no other one covers.
 * `room` = between the walls. Used by clicks in the room and by the design assistant.
 */
export function ceilingForRoom(
  template: CeilingTemplate,
  spot: [number, number],
  room: PlanRect,
  ceilings: CeilingFeature[],
): { change: CeilingFeature } | { add: CeilingFeature } {
  const existing = ceilingToChange(ceilings, spot, template);
  if (existing) return { change: withTemplate(existing, template) };
  const area = isBoardCeiling(template) ? freeArea(spot, room, ceilings) : room;
  return {
    add: makeCeiling(template, spot, [area.minX, 0, area.minZ], [area.maxX, 0, area.maxZ]),
  };
}

/**
 * How many earlier ceilings each ceiling lies over (0 = none): it hangs `CEILING_LAYER_M` lower
 * and narrower per layer, so overlapping ceilings never flicker.
 */
export function ceilingLayers(ceilings: CeilingFeature[]): number[] {
  const boxes = ceilings.map(ceilingFootprint);
  const layers: number[] = [];
  for (let i = 0; i < boxes.length; i++) {
    let layer = 0;
    for (let j = 0; j < i; j++) {
      if (overlap(boxes[i]!, boxes[j]!)) layer = Math.max(layer, layers[j]! + 1);
    }
    layers.push(layer);
  }
  return layers;
}

/** A rectangle frame (4 boards) between an outer and inner size, from y0 down to y1. */
function frame(
  outerW: number,
  outerD: number,
  border: number,
  top: number,
  bottom: number,
): CeilingBoard[] {
  const height = top - bottom;
  const y = (top + bottom) / 2;
  const innerD = Math.max(0, outerD - 2 * border);
  return [
    { center: [0, y, -(outerD - border) / 2], size: [outerW, height, border] },
    { center: [0, y, (outerD - border) / 2], size: [outerW, height, border] },
    { center: [-(outerW - border) / 2, y, 0], size: [border, height, innerD] },
    { center: [(outerW - border) / 2, y, 0], size: [border, height, innerD] },
  ];
}

/**
 * The boards of a false ceiling, in its own frame: origin at its centre on the real ceiling,
 * y going down to −drop.
 */
export function ceilingBoards(ceiling: CeilingFeature): CeilingBoard[] {
  const { widthM: w, depthM: d, dropM: drop } = ceiling;
  const border = Math.min(ceiling.borderM, Math.min(w, d) / 2 - 0.05);
  switch (ceiling.template) {
    case 'flat':
      // A board at the drop height plus the fascia boards around its edge.
      return [
        { center: [0, -drop + BOARD_M / 2, 0], size: [w, BOARD_M, d] },
        ...frame(w, d, BOARD_M, 0, -drop + BOARD_M),
      ];
    case 'border': {
      const lip = Math.max(BOARD_M, drop - COVE_GAP_M);
      return [
        // Bottom of the border
        ...frame(w, d, border, -drop + BOARD_M, -drop),
        // Outer side up to the ceiling
        ...frame(w, d, BOARD_M, 0, -drop + BOARD_M),
        // Inner lip, with a gap above it for the cove light
        ...frame(
          w - 2 * border + 2 * BOARD_M,
          d - 2 * border + 2 * BOARD_M,
          BOARD_M,
          -drop + lip,
          -drop + BOARD_M,
        ),
      ];
    }
    case 'tray': {
      const inner = Math.min(border * 0.6, Math.min(w, d) / 2 - border - 0.05);
      const outerW = w;
      const innerW = w - 2 * border;
      const innerD = d - 2 * border;
      return [
        ...frame(outerW, d, border, 0, -drop),
        ...(inner > 0.05 ? frame(innerW, innerD, inner, 0, -drop / 2) : []),
      ];
    }
    case 'slats': {
      const slat = Math.max(0.01, ceiling.borderM);
      const gap = Math.max(0.005, ceiling.gapM);
      const count = Math.max(1, Math.floor((w + gap) / (slat + gap)));
      const used = count * slat + (count - 1) * gap;
      const height = Math.min(0.1, drop);
      const boards: CeilingBoard[] = [];
      for (let i = 0; i < count; i++) {
        const x = -used / 2 + slat / 2 + i * (slat + gap);
        boards.push({ center: [x, -drop + height / 2, 0], size: [slat, height, d] });
      }
      return boards;
    }
  }
}

/** Cove lights: along the inner edge of a border / tray ceiling, just below the gap. */
export function coveLines(ceiling: CeilingFeature): CoveLine[] {
  if (!ceiling.coveLight.enabled || ceiling.template === 'flat' || ceiling.template === 'slats') {
    return [];
  }
  const { widthM: w, depthM: d, dropM: drop } = ceiling;
  const border = Math.min(ceiling.borderM, Math.min(w, d) / 2 - 0.05);
  const innerW = w - 2 * border;
  const innerD = d - 2 * border;
  if (innerW <= 0.1 || innerD <= 0.1) return [];
  // Border: behind the inner lip, shining out of the gap. Tray: along the lower step's inner
  // edge, washing the upper step with light.
  const tray = ceiling.template === 'tray';
  const y = tray ? -drop + 0.03 : -drop + Math.max(BOARD_M, drop - COVE_GAP_M) - 0.01;
  const inset = tray ? -0.03 : 0.1;
  return [
    { center: [0, y, -innerD / 2 - inset], lengthM: innerW, rotationYDeg: 0 },
    { center: [0, y, innerD / 2 + inset], lengthM: innerW, rotationYDeg: 0 },
    { center: [-innerW / 2 - inset, y, 0], lengthM: innerD, rotationYDeg: 90 },
    { center: [innerW / 2 + inset, y, 0], lengthM: innerD, rotationYDeg: 90 },
  ];
}

import type { Surface, WindowItem, WindowTemplate } from '@dreamstudio/shared';
import { newObjectId } from './furniture';

type Vec3 = [number, number, number];

/** A frame bar or sill, in the window's own frame (origin = opening centre, +z into the room). */
export interface WindowBar {
  center: Vec3;
  size: Vec3;
  /** Window sill (inside board) — shown in the frame colour. */
  sill?: boolean;
}

/** One glass pane: centre and size (thin along z). */
export interface WindowPane {
  center: Vec3;
  size: [number, number];
}

export const WINDOW_TEMPLATES: {
  id: WindowTemplate;
  name: string;
  description: string;
  widthM: number;
  heightM: number;
  /** Height of the bottom of the opening above the floor. */
  sillM: number;
  panes: number;
}[] = [
  {
    id: 'casement',
    name: 'Casement window',
    description: 'Side-hung panes',
    widthM: 1.2,
    heightM: 1.2,
    sillM: 0.9,
    panes: 2,
  },
  {
    id: 'sliding',
    name: 'Sliding window',
    description: 'Panes slide sideways',
    widthM: 1.8,
    heightM: 1.2,
    sillM: 0.9,
    panes: 2,
  },
  {
    id: 'picture',
    name: 'Picture window',
    description: 'One large fixed pane',
    widthM: 2.0,
    heightM: 1.5,
    sillM: 0.6,
    panes: 1,
  },
  {
    id: 'french',
    name: 'French door',
    description: 'Glass door to the floor',
    widthM: 1.5,
    heightM: 2.1,
    sillM: 0,
    panes: 2,
  },
];

export const windowTemplate = (template: WindowTemplate) =>
  WINDOW_TEMPLATES.find((item) => item.id === template) ?? WINDOW_TEMPLATES[0]!;

const FRAME: Surface = { type: 'color', color: '#f4f4f2', finish: 'satin' };

/** Wall thickness used when it cannot be measured. */
export const DEFAULT_WALL_M = 0.15;

/**
 * A new window on a clicked wall: `point` on the wall's room side, `normal` pointing into
 * the room, `thicknessM` of the wall (measured), `floorY` for the sill height.
 */
export function makeWindow(
  template: WindowTemplate,
  point: Vec3,
  normal: Vec3,
  thicknessM: number,
  floorY: number,
): WindowItem {
  const spec = windowTemplate(template);
  const depth = Math.min(1.2, Math.max(0.05, thicknessM));
  const length = Math.hypot(normal[0], normal[2]) || 1;
  const nx = normal[0] / length;
  const nz = normal[2] / length;
  return {
    id: newObjectId(),
    template,
    // Centre of the opening, in the middle of the wall.
    position: [
      point[0] - (nx * depth) / 2,
      floorY + spec.sillM + spec.heightM / 2,
      point[2] - (nz * depth) / 2,
    ],
    // The window's +z (its front) faces into the room.
    rotationYDeg: Math.round(((Math.atan2(nx, nz) * 180) / Math.PI) * 10) / 10,
    widthM: spec.widthM,
    heightM: spec.heightM,
    depthM: depth,
    panes: spec.panes,
    frame: FRAME,
  };
}

const FRAME_M = 0.06;
const FRAME_DEPTH_M = 0.07;
const MULLION_M = 0.05;

/** The frame bars, sill and glass panes of a window, in its own frame. */
export function windowParts(window: WindowItem): { bars: WindowBar[]; panes: WindowPane[] } {
  const { widthM: w, heightM: h, depthM: wall } = window;
  const panes = Math.max(1, window.panes);
  const thin = window.template === 'picture' ? FRAME_M * 0.7 : FRAME_M;
  const bars: WindowBar[] = [
    { center: [0, h / 2 - thin / 2, 0], size: [w, thin, FRAME_DEPTH_M] },
    { center: [0, -h / 2 + thin / 2, 0], size: [w, thin, FRAME_DEPTH_M] },
    { center: [-w / 2 + thin / 2, 0, 0], size: [thin, h - 2 * thin, FRAME_DEPTH_M] },
    { center: [w / 2 - thin / 2, 0, 0], size: [thin, h - 2 * thin, FRAME_DEPTH_M] },
  ];
  const innerW = w - 2 * thin;
  const innerH = h - 2 * thin;
  const paneW = (innerW - (panes - 1) * MULLION_M) / panes;
  const glass: WindowPane[] = [];

  if (window.template === 'sliding') {
    // Sashes overlap a little and sit one behind the other.
    const sashW = innerW / panes + MULLION_M / 2;
    for (let i = 0; i < panes; i++) {
      const x = -innerW / 2 + sashW / 2 + i * ((innerW - sashW) / Math.max(1, panes - 1));
      const z = (i % 2 === 0 ? 1 : -1) * 0.018;
      bars.push(
        { center: [x - sashW / 2 + MULLION_M / 2, 0, z], size: [MULLION_M, innerH, 0.03] },
        { center: [x + sashW / 2 - MULLION_M / 2, 0, z], size: [MULLION_M, innerH, 0.03] },
        { center: [x, innerH / 2 - MULLION_M / 2, z], size: [sashW, MULLION_M, 0.03] },
        { center: [x, -innerH / 2 + MULLION_M / 2, z], size: [sashW, MULLION_M, 0.03] },
      );
      glass.push({ center: [x, 0, z], size: [sashW - 2 * MULLION_M, innerH - 2 * MULLION_M] });
    }
  } else {
    for (let i = 0; i < panes; i++) {
      const x = -innerW / 2 + paneW / 2 + i * (paneW + MULLION_M);
      if (i > 0) {
        bars.push({
          center: [x - paneW / 2 - MULLION_M / 2, 0, 0],
          size: [MULLION_M, innerH, FRAME_DEPTH_M],
        });
      }
      glass.push({ center: [x, 0, 0], size: [paneW, innerH] });
    }
    // French doors have a low rail; casements a sash border on each pane.
    if (window.template === 'french') {
      bars.push({ center: [0, -innerH / 2 + 0.25, 0], size: [innerW, 0.1, FRAME_DEPTH_M * 0.8] });
    }
  }

  // Inside window board (not for doors).
  if (window.template !== 'french') {
    bars.push({
      center: [0, -h / 2 - 0.015, wall / 4 + 0.025],
      size: [w + 0.1, 0.03, wall / 2 + 0.05],
      sill: true,
    });
  }
  return { bars, panes: glass };
}

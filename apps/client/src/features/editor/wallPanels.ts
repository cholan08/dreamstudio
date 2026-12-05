import type { Surface, WallPanel, WallPanelTemplate } from '@dreamstudio/shared';
import { newObjectId } from './furniture';

type Vec3 = [number, number, number];

/** A board of a wall panel, in the panel's own frame (origin = centre of its back, +z out of the wall). */
export interface PanelBoard {
  center: Vec3;
  size: Vec3;
}

export const WALL_PANEL_TEMPLATES: {
  id: WallPanelTemplate;
  name: string;
  description: string;
  widthM: number;
  heightM: number;
  /** Height of the bottom edge above the floor. */
  bottomM: number;
  surface: Surface;
}[] = [
  {
    id: 'flat',
    name: 'Flat panel',
    description: 'One smooth board',
    widthM: 1.2,
    heightM: 2.4,
    bottomM: 0,
    surface: { type: 'color', color: '#d6c3a1', finish: 'satin' },
  },
  {
    id: 'fluted',
    name: 'Fluted panel',
    description: 'Vertical ribs, close together',
    widthM: 1.2,
    heightM: 2.4,
    bottomM: 0,
    surface: { type: 'color', color: '#efe9dc', finish: 'matte' },
  },
  {
    id: 'slats',
    name: 'Wooden slats',
    description: 'Slats on a dark backing',
    widthM: 1.2,
    heightM: 2.4,
    bottomM: 0,
    surface: { type: 'color', color: '#8a5a3b', finish: 'satin' },
  },
  {
    id: 'wainscot',
    name: 'Wainscoting',
    description: 'Lower wall with frames and a rail',
    widthM: 2.4,
    heightM: 0.9,
    bottomM: 0,
    surface: { type: 'color', color: '#f4f4f2', finish: 'satin' },
  },
];

export const wallPanelTemplate = (template: WallPanelTemplate) =>
  WALL_PANEL_TEMPLATES.find((item) => item.id === template) ?? WALL_PANEL_TEMPLATES[0]!;

/** How far a panel stands out from the wall (its thickest part). */
export const PANEL_DEPTH_M = 0.03;

/**
 * A new panel on a clicked wall: `point` on the wall's room side, `normal` pointing into the
 * room, `floorY` for the height. Its bottom sits on the floor (or at the template's height).
 */
export function makeWallPanel(
  template: WallPanelTemplate,
  point: Vec3,
  normal: Vec3,
  floorY: number,
): WallPanel {
  const spec = wallPanelTemplate(template);
  const length = Math.hypot(normal[0], normal[2]) || 1;
  const nx = normal[0] / length;
  const nz = normal[2] / length;
  return {
    id: newObjectId(),
    template,
    // 1 mm off the wall, so the two surfaces never flicker.
    position: [
      point[0] + nx * 0.001,
      floorY + spec.bottomM + spec.heightM / 2,
      point[2] + nz * 0.001,
    ],
    rotationYDeg: Math.round(((Math.atan2(nx, nz) * 180) / Math.PI) * 10) / 10,
    widthM: spec.widthM,
    heightM: spec.heightM,
    surface: spec.surface,
  };
}

/** Evenly spaced vertical strips across the width (ribs, slats). */
function strips(
  width: number,
  height: number,
  stripWidth: number,
  gap: number,
  depth: number,
  z: number,
): PanelBoard[] {
  const count = Math.max(1, Math.floor((width + gap) / (stripWidth + gap)));
  const used = count * stripWidth + (count - 1) * gap;
  return Array.from({ length: count }, (_, i) => ({
    center: [-used / 2 + stripWidth / 2 + i * (stripWidth + gap), 0, z] as Vec3,
    size: [stripWidth, height, depth] as Vec3,
  }));
}

/** The boards of a wall panel, in its own frame. */
export function panelBoards(panel: WallPanel): { boards: PanelBoard[]; backing: PanelBoard[] } {
  const w = panel.widthM;
  const h = panel.heightM;
  switch (panel.template) {
    case 'flat':
      return { boards: [{ center: [0, 0, 0.009], size: [w, h, 0.018] }], backing: [] };
    case 'fluted':
      // Ribs on a thin board of the same finish.
      return {
        boards: [
          { center: [0, 0, 0.004], size: [w, h, 0.008] },
          ...strips(w, h, 0.025, 0.008, 0.014, 0.008 + 0.007),
        ],
        backing: [],
      };
    case 'slats':
      // Slats on a dark felt backing.
      return {
        boards: strips(w, h, 0.04, 0.02, 0.02, 0.012 + 0.01),
        backing: [{ center: [0, 0, 0.006], size: [w, h, 0.012] }],
      };
    case 'wainscot': {
      const rail = 0.05;
      const frame = 0.06;
      const boards: PanelBoard[] = [
        // Base board and the cap rail
        { center: [0, 0, 0.006], size: [w, h, 0.012] },
        { center: [0, h / 2 - rail / 2, 0.02], size: [w + 0.02, rail, 0.04] },
        { center: [0, -h / 2 + 0.06, 0.016], size: [w, 0.12, 0.02] },
      ];
      // Raised frames, about 0.6 m wide.
      const inner = h - rail - 0.12 - 2 * frame;
      const count = Math.max(1, Math.round(w / 0.6));
      const each = (w - (count + 1) * frame) / count;
      const midY = (-h / 2 + 0.12 + (h / 2 - rail)) / 2;
      if (each > 0.1 && inner > 0.1) {
        for (let i = 0; i < count; i++) {
          const x = -w / 2 + frame + each / 2 + i * (each + frame);
          boards.push(
            {
              center: [x, midY + inner / 2 + frame / 2, 0.016],
              size: [each + 2 * frame, frame, 0.008],
            },
            {
              center: [x, midY - inner / 2 - frame / 2, 0.016],
              size: [each + 2 * frame, frame, 0.008],
            },
            { center: [x - each / 2 - frame / 2, midY, 0.016], size: [frame, inner, 0.008] },
            { center: [x + each / 2 + frame / 2, midY, 0.016], size: [frame, inner, 0.008] },
          );
        }
      }
      return { boards, backing: [] };
    }
  }
}

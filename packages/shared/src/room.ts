import { z } from 'zod';

/**
 * Things designers add to the room itself: false ceilings, windows, the view outside, and the
 * look of the surfaces we build (or of a furniture model's materials). All sizes in metres.
 */

/** Surface finish of a plain colour. */
export const colorFinishSchema = z.enum(['matte', 'satin', 'gloss']);
export type ColorFinish = z.infer<typeof colorFinishSchema>;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid colour.');
const itemId = z.string().min(1).max(64);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const turnDeg = z.number().min(-3600).max(3600);

/** A plain colour with a finish, or a material from the company library. */
export const surfaceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('color'), color: hexColor, finish: colorFinishSchema }),
  z.object({ type: z.literal('library'), materialId: z.string().uuid() }),
]);
export type Surface = z.infer<typeof surfaceSchema>;

export const ceilingTemplateSchema = z.enum(['flat', 'border', 'tray', 'slats']);
export type CeilingTemplate = z.infer<typeof ceilingTemplateSchema>;

export const MAX_CEILINGS = 50;

/**
 * A false ceiling hung below the room's ceiling.
 * - flat: one board · border: a frame around an open middle, with a cove light
 * - tray: two steps · slats: wooden slats with gaps
 */
export const ceilingFeatureSchema = z.object({
  id: itemId,
  template: ceilingTemplateSchema,
  /** Centre on the floor plan: x, z. */
  center: z.tuple([z.number(), z.number()]),
  rotationYDeg: turnDeg,
  widthM: z.number().min(0.2).max(30),
  depthM: z.number().min(0.2).max(30),
  /** How far the lowest face hangs below the room's ceiling. */
  dropM: z.number().min(0.03).max(1.5),
  /** Border width (border, tray) or slat width (slats). */
  borderM: z.number().min(0.02).max(5),
  /** Gap between slats. */
  gapM: z.number().min(0.01).max(1),
  surface: surfaceSchema,
  /** Hidden LED along the inner edge of a border or tray ceiling, shining up. */
  coveLight: z.object({
    enabled: z.boolean(),
    lumensPerM: z.number().min(0).max(3000),
    temperatureK: z.number().int().min(1800).max(8000),
    /** Coloured LED instead of white. */
    color: hexColor.optional(),
  }),
});
export type CeilingFeature = z.infer<typeof ceilingFeatureSchema>;

export const windowTemplateSchema = z.enum(['casement', 'sliding', 'picture', 'french']);
export type WindowTemplate = z.infer<typeof windowTemplateSchema>;

export const MAX_WINDOWS = 50;

/** A window (or glass door) in a wall. Its opening is cut into the walls it overlaps. */
export const windowItemSchema = z.object({
  id: itemId,
  template: windowTemplateSchema,
  /** Centre of the opening, in the middle of the wall's thickness. */
  position: vec3,
  /** Turn around the vertical axis; the window's front (+Z) faces into the room. */
  rotationYDeg: turnDeg,
  widthM: z.number().min(0.3).max(8),
  heightM: z.number().min(0.3).max(4),
  /** Wall thickness the opening goes through (measured when placed). */
  depthM: z.number().min(0.02).max(1.5),
  /** Glass panes side by side. */
  panes: z.number().int().min(1).max(8),
  frame: surfaceSchema,
});
export type WindowItem = z.infer<typeof windowItemSchema>;

export const wallPanelTemplateSchema = z.enum(['flat', 'fluted', 'slats', 'wainscot']);
export type WallPanelTemplate = z.infer<typeof wallPanelTemplateSchema>;

export const MAX_WALL_PANELS = 50;

/**
 * Panelling on a wall: a flat board, fluted ribs, wooden slats, or wainscoting (lower half
 * with a top rail). Stands in front of the wall's room side.
 */
export const wallPanelSchema = z.object({
  id: itemId,
  template: wallPanelTemplateSchema,
  /** Centre of the panel's back, on the wall's room side. */
  position: vec3,
  /** Turn around the vertical axis; the panel's front (+Z) faces into the room. */
  rotationYDeg: turnDeg,
  widthM: z.number().min(0.1).max(20),
  heightM: z.number().min(0.1).max(6),
  surface: surfaceSchema,
});
export type WallPanel = z.infer<typeof wallPanelSchema>;

/** Panoramas seen through the windows (CC0 pictures from Poly Haven, shipped with the app). */
export const outsideSceneSchema = z.enum([
  'none',
  'garden',
  'city',
  'sea',
  'hills',
  'evening',
  'night',
]);
export type OutsideScene = z.infer<typeof outsideSceneSchema>;

/** The world outside the room, seen through windows (also in photoreal images and videos). */
export const outsideViewSchema = z.object({
  scene: outsideSceneSchema,
  /** Turns the panorama, to choose what each window looks onto. */
  rotationDeg: z.number().min(0).max(360),
  brightness: z.number().min(0.1).max(4),
  /** The daytime panorama the designer chose, so a Day mood can bring it back after Night. */
  dayScene: outsideSceneSchema.optional(),
});
export type OutsideView = z.infer<typeof outsideViewSchema>;

export const DEFAULT_OUTSIDE_VIEW: OutsideView = { scene: 'none', rotationDeg: 0, brightness: 1 };

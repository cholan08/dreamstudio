import { z } from 'zod';
import { lightingSchema } from './lighting.js';
import {
  ceilingFeatureSchema,
  colorFinishSchema,
  MAX_CEILINGS,
  MAX_WALL_PANELS,
  MAX_WINDOWS,
  outsideViewSchema,
  surfaceSchema,
  wallPanelSchema,
  windowItemSchema,
} from './room.js';

export * from './room.js';

/**
 * The material chosen for one part.
 * - `source`: a material from the imported Cabinet Vision file (its material ID).
 * - `color`: a plain colour with a finish.
 * - `library`: a material from the company's library (its ID).
 * (Adding a type keeps old saves valid, so `schemaVersion` stays 1.)
 */
export const materialAssignmentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('source'), materialId: z.string().min(1).max(200) }),
  z.object({
    type: z.literal('color'),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid colour.'),
    finish: colorFinishSchema,
  }),
  z.object({ type: z.literal('library'), materialId: z.string().uuid() }),
]);
export type MaterialAssignment = z.infer<typeof materialAssignmentSchema>;

export const MAX_SCENE_PARTS = 50_000;
export const MAX_PLACED_OBJECTS = 500;

/** A furniture model placed in the room. Position = bottom centre of the model, metres. */
export const placedObjectSchema = z.object({
  id: z.string().min(1).max(64),
  modelId: z.string().uuid(),
  position: z.tuple([z.number(), z.number(), z.number()]),
  /** Turn around the vertical axis, degrees. */
  rotationYDeg: z.number().min(-3600).max(3600),
  /** Size compared with the model file (1 = as is). Optional: older scenes have none. */
  scale: z.number().min(0.1).max(10).optional(),
  /** New look per material of the model (by the material's name in the file). */
  materials: z
    .record(z.string().min(1).max(200), surfaceSchema)
    .refine((slots) => Object.keys(slots).length <= 100, 'Too many materials.')
    .optional(),
});
export type PlacedObject = z.infer<typeof placedObjectSchema>;

export const MAX_CAMERA_VIEWS = 50;
const vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** A saved camera view, for photoreal images (and later videos). Metres. */
export const cameraViewSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1, 'Enter a name.').max(60),
  /** Orbit (outside view) or Walk (eye height, ceiling shown). */
  mode: z.enum(['orbit', 'walk']),
  position: vec3,
  /** The point the camera looks at. */
  target: vec3,
  /** Vertical field of view, degrees. */
  fovDeg: z.number().min(10).max(120),
});
export type CameraView = z.infer<typeof cameraViewSchema>;

/**
 * Editor choices for one import (version). Saved as JSON; `schemaVersion` lets us
 * upgrade old saves later. Parts are keyed by their Cabinet Vision node ID (`cvNodeId`).
 */
export const sceneDataSchema = z.object({
  schemaVersion: z.literal(1),
  materials: z
    .record(z.string().min(1).max(300), materialAssignmentSchema)
    .refine((materials) => Object.keys(materials).length <= MAX_SCENE_PARTS, 'Too many parts.'),
  /** Optional, so scenes saved before M4 stay valid (missing = DEFAULT_LIGHTING). */
  lighting: lightingSchema.optional(),
  /** Placed furniture (M5). Optional, so older scenes stay valid (missing = none). */
  furniture: z.array(placedObjectSchema).max(MAX_PLACED_OBJECTS).optional(),
  /** Saved camera views (M6). Optional, so older scenes stay valid (missing = none). */
  views: z.array(cameraViewSchema).max(MAX_CAMERA_VIEWS).optional(),
  /** False ceilings (missing = none). */
  ceilings: z.array(ceilingFeatureSchema).max(MAX_CEILINGS).optional(),
  /** Windows cut into the walls (missing = none). */
  windows: z.array(windowItemSchema).max(MAX_WINDOWS).optional(),
  /** Panelling on walls (missing = none). */
  wallPanels: z.array(wallPanelSchema).max(MAX_WALL_PANELS).optional(),
  /** The view outside the windows (missing = none). */
  outsideView: outsideViewSchema.optional(),
});
export type SceneData = z.infer<typeof sceneDataSchema>;

export const EMPTY_SCENE_DATA: SceneData = { schemaVersion: 1, materials: {} };

/** `GET` / `PUT /api/imports/:id/scene`. */
export const sceneResponseSchema = z.object({
  importId: z.string(),
  data: sceneDataSchema,
  /** When it was last saved; null if never. */
  updatedAt: z.string().nullable(),
});
export type SceneResponse = z.infer<typeof sceneResponseSchema>;

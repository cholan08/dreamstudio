import { z } from 'zod';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const lightId = z.string().min(1).max(64);
/** Colour temperature in kelvin: 2700 warm white · 4000 neutral · 6500 daylight. */
const temperatureK = z.number().int().min(1800).max(8000);
const lumens = z.number().min(0).max(20000);
const turnDeg = z.number().min(-360).max(360);
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid colour.');

export const environmentPresetSchema = z.enum(['studio', 'daylight', 'evening', 'night']);
export type EnvironmentPreset = z.infer<typeof environmentPresetSchema>;

/**
 * A ceiling downlight. Position in metres (centre of the light, on the ceiling).
 * `style`: recessed round (default), recessed square, or a surface-mounted spot.
 */
export const ceilingLightSchema = z.object({
  id: lightId,
  type: z.literal('ceiling'),
  position: vec3,
  lumens,
  temperatureK,
  beamAngleDeg: z.number().min(10).max(170),
  style: z.enum(['round', 'square', 'surface']).optional(),
});

/**
 * An LED strip. Position = centre of the strip. `kind`: under wall units (default, shines
 * down), toe-kick under base units (down onto the floor), inside a cabinet (down), on top of
 * wall units (shines up). `color` makes it a coloured LED instead of white.
 */
export const ledStripSchema = z.object({
  id: lightId,
  type: z.literal('led'),
  position: vec3,
  rotationYDeg: turnDeg,
  lengthM: z.number().min(0.05).max(20),
  lumensPerM: z.number().min(0).max(5000),
  temperatureK,
  kind: z.enum(['under', 'toe', 'inside', 'top']).optional(),
  color: hexColor.optional(),
});

/** A track on the ceiling with spots along it. Position = centre of the rail. */
export const trackLightSchema = z.object({
  id: lightId,
  type: z.literal('track'),
  position: vec3,
  rotationYDeg: turnDeg,
  lengthM: z.number().min(0.3).max(6),
  spots: z.number().int().min(1).max(8),
  /** Per spot. */
  lumens,
  temperatureK,
  beamAngleDeg: z.number().min(10).max(120),
  /** How far the spots lean away from straight down. */
  tiltDeg: z.number().min(0).max(80),
});

/** A pendant lamp hanging from the ceiling. Position = top centre of the shade. */
export const pendantLightSchema = z.object({
  id: lightId,
  type: z.literal('pendant'),
  position: vec3,
  style: z.enum(['dome', 'globe', 'cone', 'drum']),
  /** Shade diameter. */
  sizeM: z.number().min(0.1).max(1.5),
  lumens,
  temperatureK,
  shade: hexColor,
});

/** A wall light. Position = centre of the fixture, on the wall; it faces into the room (+Z). */
export const wallLightSchema = z.object({
  id: lightId,
  type: z.literal('wall'),
  position: vec3,
  rotationYDeg: turnDeg,
  /** Up-and-down beams, or a glowing sconce. */
  style: z.enum(['updown', 'sconce']),
  lumens,
  temperatureK,
});

/** A floor or table lamp. Position = bottom centre (on the floor, a table or a counter). */
export const lampLightSchema = z.object({
  id: lightId,
  type: z.literal('lamp'),
  position: vec3,
  style: z.enum(['floor', 'table']),
  lumens,
  temperatureK,
  shade: hexColor,
});

export const sceneLightSchema = z.discriminatedUnion('type', [
  ceilingLightSchema,
  ledStripSchema,
  trackLightSchema,
  pendantLightSchema,
  wallLightSchema,
  lampLightSchema,
]);
export type SceneLight = z.infer<typeof sceneLightSchema>;
export type CeilingLight = z.infer<typeof ceilingLightSchema>;
export type LedStrip = z.infer<typeof ledStripSchema>;
export type TrackLight = z.infer<typeof trackLightSchema>;
export type PendantLight = z.infer<typeof pendantLightSchema>;
export type WallLight = z.infer<typeof wallLightSchema>;
export type LampLight = z.infer<typeof lampLightSchema>;

export const MAX_LIGHTS = 150;

/**
 * Groups of lights with one switch and dimmer each, like the switches on a real wall.
 * The group of a light follows from its type (and an LED strip's kind); `cove` are the hidden
 * LEDs of false ceilings.
 */
export const lightGroupSchema = z.enum([
  'ceiling',
  'pendant',
  'wall',
  'lamp',
  'under',
  'toe',
  'inside',
  'top',
  'cove',
]);
export type LightGroup = z.infer<typeof lightGroupSchema>;

export const lightSwitchSchema = z.object({
  on: z.boolean(),
  /** Dimmer, 0–1. */
  dim: z.number().min(0).max(1),
});
export type LightSwitch = z.infer<typeof lightSwitchSchema>;

/** One-click lighting moods. */
export const lightingMoodSchema = z.enum(['morning', 'day', 'evening', 'night']);
export type LightingMood = z.infer<typeof lightingMoodSchema>;

/** All lighting of a scene (saved with the version's materials). */
export const lightingSchema = z.object({
  environment: z.object({
    preset: environmentPresetSchema,
    intensity: z.number().min(0).max(3),
  }),
  sun: z.object({
    enabled: z.boolean(),
    /** Time of day, 5–21 (decimal hours); sets the sun's height and colour. */
    hour: z.number().min(5).max(21),
    /** Compass direction the sun comes from, degrees. */
    azimuthDeg: z.number().min(0).max(360),
    intensity: z.number().min(0).max(10),
  }),
  shadows: z.boolean(),
  exposure: z.number().min(0.2).max(3),
  lights: z.array(sceneLightSchema).max(MAX_LIGHTS),
  /** Switch and dimmer per group (missing group = on, full brightness). */
  switches: z.partialRecord(lightGroupSchema, lightSwitchSchema).optional(),
  /** The mood last applied (for highlighting it); null after manual changes are fine too. */
  mood: lightingMoodSchema.nullable().optional(),
});
export type Lighting = z.infer<typeof lightingSchema>;

/** Lighting of a scene that has never been lit by a designer. */
export const DEFAULT_LIGHTING: Lighting = {
  environment: { preset: 'studio', intensity: 1 },
  sun: { enabled: true, hour: 14, azimuthDeg: 135, intensity: 1.5 },
  shadows: true,
  exposure: 1,
  lights: [],
};

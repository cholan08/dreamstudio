import { z } from 'zod';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const lightId = z.string().min(1).max(64);
/** Colour temperature in kelvin: 2700 warm white · 4000 neutral · 6500 daylight. */
const temperatureK = z.number().int().min(1800).max(8000);

export const environmentPresetSchema = z.enum(['studio', 'daylight', 'evening', 'night']);
export type EnvironmentPreset = z.infer<typeof environmentPresetSchema>;

/** A ceiling downlight. Position in metres (centre of the light). */
export const ceilingLightSchema = z.object({
  id: lightId,
  type: z.literal('ceiling'),
  position: vec3,
  lumens: z.number().min(0).max(20000),
  temperatureK,
  beamAngleDeg: z.number().min(10).max(170),
});

/** An LED strip shining down (e.g. under wall cabinets). Position = centre of the strip. */
export const ledStripSchema = z.object({
  id: lightId,
  type: z.literal('led'),
  position: vec3,
  rotationYDeg: z.number().min(-360).max(360),
  lengthM: z.number().min(0.05).max(20),
  lumensPerM: z.number().min(0).max(5000),
  temperatureK,
});

export const sceneLightSchema = z.discriminatedUnion('type', [ceilingLightSchema, ledStripSchema]);
export type SceneLight = z.infer<typeof sceneLightSchema>;
export type CeilingLight = z.infer<typeof ceilingLightSchema>;
export type LedStrip = z.infer<typeof ledStripSchema>;

export const MAX_LIGHTS = 100;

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

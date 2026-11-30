import type { CeilingLight, EnvironmentPreset, LedStrip, Lighting } from '@dreamstudio/shared';
import type { PartInfo } from './editorStore';

export type Vec3 = [number, number, number];

/**
 * Lumens are real-world values (as on product sheets), but our scene brightness is relative
 * (the environment light is not in physical units). This factor makes an 800 lm downlight
 * look like a downlight next to the default environment. Tune by eye if needed.
 */
export const LUMEN_SCALE = 0.04;

export const ENVIRONMENT_PRESETS: Record<
  EnvironmentPreset,
  { label: string; intensity: number; background: string }
> = {
  studio: { label: 'Studio', intensity: 1, background: '#f5f5f5' },
  daylight: { label: 'Daylight', intensity: 1.3, background: '#eef4fb' },
  evening: { label: 'Evening', intensity: 0.45, background: '#2e2826' },
  night: { label: 'Night', intensity: 0.08, background: '#0e1116' },
};

/** Kelvin → RGB (0–1), Tanner Helland's approximation. 2700 K ≈ warm white, 6500 K ≈ daylight. */
export function kelvinToRgb(kelvin: number): Vec3 {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g =
    t <= 66
      ? 99.4708025861 * Math.log(t) - 161.1195681661
      : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const clamp = (value: number) => Math.min(255, Math.max(0, value)) / 255;
  return [clamp(r), clamp(g), clamp(b)];
}

export const temperatureLabel = (kelvin: number): string =>
  kelvin < 3300 ? 'warm' : kelvin < 5000 ? 'neutral' : 'cool';

/**
 * Sun height from the time of day: rises 06:00, highest (60°) at 13:00, sets 20:00.
 * Returns the elevation in degrees and a unit vector pointing from the room towards the sun.
 */
export function sunDirection(
  hour: number,
  azimuthDeg: number,
): { elevationDeg: number; vector: Vec3 } {
  const dayFraction = (hour - 6) / 14;
  const elevationDeg = Math.max(
    -10,
    60 * Math.sin(Math.PI * Math.min(1, Math.max(0, dayFraction))),
  );
  const elevation = (Math.max(elevationDeg, 2) * Math.PI) / 180; // keep a little light at dusk
  const azimuth = (azimuthDeg * Math.PI) / 180;
  return {
    elevationDeg,
    vector: [
      Math.cos(elevation) * Math.sin(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.cos(azimuth),
    ],
  };
}

/** Low sun is warm and weak; high sun is white. */
export function sunAppearance(hour: number): { temperatureK: number; strength: number } {
  const { elevationDeg } = sunDirection(hour, 0);
  const height = Math.min(1, Math.max(0, elevationDeg / 40));
  return { temperatureK: Math.round(2200 + 3300 * height), strength: 0.25 + 0.75 * height };
}

export const formatHour = (hour: number): string => {
  const whole = Math.floor(hour);
  const minutes = Math.round((hour - whole) * 60);
  return `${String(whole).padStart(2, '0')}:${String(minutes === 60 ? 0 : minutes).padStart(2, '0')}`;
};

/** three.js SpotLight intensity (candela, scaled) for a downlight of `lumens` and beam angle. */
export function downlightIntensity(light: Pick<CeilingLight, 'lumens' | 'beamAngleDeg'>): number {
  const half = (light.beamAngleDeg * Math.PI) / 360;
  const solidAngle = 2 * Math.PI * (1 - Math.cos(half));
  return (light.lumens / solidAngle) * LUMEN_SCALE;
}

export const LED_STRIP_WIDTH_M = 0.012;

/** three.js RectAreaLight intensity (nits, scaled) for an LED strip. */
export function ledIntensity(light: Pick<LedStrip, 'lengthM' | 'lumensPerM'>): number {
  const lumens = light.lumensPerM * light.lengthM * LUMEN_SCALE;
  return lumens / (light.lengthM * LED_STRIP_WIDTH_M * Math.PI);
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `light-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function makeCeilingLight(position: Vec3): CeilingLight {
  return {
    id: newId(),
    type: 'ceiling',
    position,
    lumens: 800,
    temperatureK: 3000,
    beamAngleDeg: 60,
  };
}

/** An LED strip along the bottom of a part (e.g. a wall cabinet), slightly shorter than it. */
export function ledUnderPart(part: Pick<PartInfo, 'boundsMin' | 'boundsMax'>): LedStrip {
  const [minX, minY, minZ] = part.boundsMin;
  const [maxX, , maxZ] = part.boundsMax;
  const sizeX = maxX - minX;
  const sizeZ = maxZ - minZ;
  const alongX = sizeX >= sizeZ;
  return {
    id: newId(),
    type: 'led',
    position: [(minX + maxX) / 2, minY - 0.005, (minZ + maxZ) / 2],
    rotationYDeg: alongX ? 0 : 90,
    lengthM: Math.max(0.1, (alongX ? sizeX : sizeZ) - 0.05),
    lumensPerM: 600,
    temperatureK: 3000,
  };
}

/** Evenly spaced downlights under the ceiling, about one per 1.5 m, 0.75 m from the walls. */
export function ceilingGrid(roomMin: Vec3, roomMax: Vec3, ceilingY: number): CeilingLight[] {
  const margin = 0.75;
  const spacing = 1.5;
  const axis = (min: number, max: number) => {
    const inner = Math.max(0, max - min - 2 * margin);
    const count = Math.max(1, Math.round(inner / spacing) + 1);
    if (count === 1) return [(min + max) / 2];
    return Array.from({ length: count }, (_, i) => min + margin + (inner * i) / (count - 1));
  };
  const lights: CeilingLight[] = [];
  for (const x of axis(roomMin[0], roomMax[0])) {
    for (const z of axis(roomMin[2], roomMax[2])) lights.push(makeCeilingLight([x, ceilingY, z]));
  }
  return lights;
}

/** Brightness of the environment light after the preset and the designer's slider. */
export const environmentIntensity = (lighting: Lighting): number =>
  ENVIRONMENT_PRESETS[lighting.environment.preset].intensity * lighting.environment.intensity;

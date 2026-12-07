import type { LightGroup, Lighting, SceneLight } from '@dreamstudio/shared';
import { kelvinToRgb, LUMEN_SCALE, type Vec3 } from './lighting';

/** Switch groups in the order they show in the panels, with readable names. */
export const LIGHT_GROUPS: { id: LightGroup; label: string }[] = [
  { id: 'ceiling', label: 'Ceiling lights' },
  { id: 'pendant', label: 'Pendants' },
  { id: 'cove', label: 'Cove lights' },
  { id: 'wall', label: 'Wall lights' },
  { id: 'lamp', label: 'Lamps' },
  { id: 'under', label: 'Under wall units' },
  { id: 'top', label: 'Above wall units' },
  { id: 'inside', label: 'Inside cabinets' },
  { id: 'toe', label: 'Toe-kick' },
];

export const groupLabel = (group: LightGroup) =>
  LIGHT_GROUPS.find((item) => item.id === group)?.label ?? group;

/** The switch a light belongs to. */
export function lightGroupOf(light: SceneLight): LightGroup {
  switch (light.type) {
    case 'ceiling':
    case 'track':
      return 'ceiling';
    case 'pendant':
      return 'pendant';
    case 'wall':
      return 'wall';
    case 'lamp':
      return 'lamp';
    case 'led':
      return light.kind ?? 'under';
  }
}

/** How bright a group is now: 0 when switched off, else its dimmer (1 = full). */
export function switchLevel(lighting: Pick<Lighting, 'switches'>, group: LightGroup): number {
  const state = lighting.switches?.[group];
  if (!state) return 1;
  return state.on ? state.dim : 0;
}

/** Colour of a light (0–1 RGB): its own colour (coloured LED) or its white temperature. */
export function lightRgb(light: { temperatureK: number; color?: string }): Vec3 {
  if (light.color) {
    const value = parseInt(light.color.slice(1), 16);
    return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
  }
  return kelvinToRgb(light.temperatureK);
}

/** three.js PointLight intensity (candela, scaled) for a bulb of `lumens` shining all around. */
export const pointIntensity = (lumens: number): number => (lumens / (4 * Math.PI)) * LUMEN_SCALE;

/** three.js SpotLight intensity (candela, scaled) for `lumens` in a beam of `beamAngleDeg`. */
export function spotIntensity(lumens: number, beamAngleDeg: number): number {
  const half = (beamAngleDeg * Math.PI) / 360;
  const solidAngle = 2 * Math.PI * (1 - Math.cos(half));
  return (lumens / solidAngle) * LUMEN_SCALE;
}

/** White temperatures designers pick most. */
export const WHITE_PRESETS: { label: string; kelvin: number }[] = [
  { label: 'Warm', kelvin: 2700 },
  { label: 'Neutral', kelvin: 4000 },
  { label: 'Cool', kelvin: 6000 },
];

/** Colours for coloured LED strips and cove lights. */
export const LED_COLORS: { name: string; color: string }[] = [
  { name: 'Red', color: '#ff2a2a' },
  { name: 'Orange', color: '#ff7a1a' },
  { name: 'Amber', color: '#ffb020' },
  { name: 'Green', color: '#22dd55' },
  { name: 'Cyan', color: '#22d3ee' },
  { name: 'Blue', color: '#2f6bff' },
  { name: 'Purple', color: '#9b3dff' },
  { name: 'Pink', color: '#ff3fa4' },
];

/** Readable name of a light, for the list. */
export function lightName(light: SceneLight): string {
  switch (light.type) {
    case 'ceiling':
      return light.style === 'square'
        ? 'Square downlight'
        : light.style === 'surface'
          ? 'Surface spot'
          : 'Round downlight';
    case 'track':
      return `Track, ${light.spots} spots`;
    case 'pendant':
      return `Pendant (${light.style})`;
    case 'wall':
      return 'Wall light';
    case 'lamp':
      return light.style === 'floor' ? 'Floor lamp' : 'Table lamp';
    case 'led':
      return `LED ${groupLabel(lightGroupOf(light)).toLowerCase()} · ${light.lengthM.toFixed(2)} m`;
  }
}

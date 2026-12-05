import type {
  LightGroup,
  Lighting,
  LightingMood,
  LightSwitch,
  OutsideScene,
  OutsideView,
} from '@dreamstudio/shared';
import { LIGHT_GROUPS } from './lightGroups';

export const MOODS: { id: LightingMood; label: string; description: string }[] = [
  { id: 'morning', label: 'Morning', description: 'Low, warm sun — lights off' },
  { id: 'day', label: 'Day', description: 'Bright daylight — lights off' },
  { id: 'evening', label: 'Evening', description: 'Sunset glow — warm lights on' },
  { id: 'night', label: 'Night', description: 'Dark outside — every light on' },
];

const DAY_SCENES: OutsideScene[] = ['garden', 'city', 'sea', 'hills'];

/** Every switch the same, with some groups dimmed. */
function switches(on: boolean, dims: Partial<Record<LightGroup, number>> = {}) {
  return Object.fromEntries(
    LIGHT_GROUPS.map(({ id }) => [id, { on, dim: dims[id] ?? 1 } satisfies LightSwitch]),
  ) as Partial<Record<LightGroup, LightSwitch>>;
}

/**
 * Applies a mood: sky, sun, exposure, which lights are on and how bright, and the view outside
 * (evening / night panoramas; the designer's daytime panorama comes back for morning and day).
 * The sun's direction and the shadows setting are kept.
 */
export function applyMood(
  mood: LightingMood,
  lighting: Lighting,
  outside: OutsideView,
): { lighting: Lighting; outsideView: OutsideView } {
  const sun = lighting.sun;
  let next: Lighting;
  switch (mood) {
    case 'morning':
      next = {
        ...lighting,
        environment: { preset: 'daylight', intensity: 0.9 },
        sun: { ...sun, enabled: true, hour: 8, intensity: 1.8 },
        exposure: 1,
        switches: switches(false),
      };
      break;
    case 'day':
      next = {
        ...lighting,
        environment: { preset: 'daylight', intensity: 1.1 },
        sun: { ...sun, enabled: true, hour: 13, intensity: 2.2 },
        exposure: 1,
        switches: switches(false),
      };
      break;
    case 'evening':
      next = {
        ...lighting,
        environment: { preset: 'evening', intensity: 1 },
        sun: { ...sun, enabled: true, hour: 18.25, intensity: 1.4 },
        exposure: 1.15,
        switches: switches(true, { ceiling: 0.6, pendant: 0.85, wall: 0.8 }),
      };
      break;
    case 'night':
      next = {
        ...lighting,
        environment: { preset: 'night', intensity: 1 },
        sun: { ...sun, enabled: false },
        exposure: 1.35,
        switches: switches(true, { ceiling: 0.85 }),
      };
      break;
  }
  next.mood = mood;

  // The view outside follows the time of day (only when there is one).
  if (outside.scene === 'none') return { lighting: next, outsideView: outside };
  const dayScene =
    outside.dayScene ?? (DAY_SCENES.includes(outside.scene) ? outside.scene : 'garden');
  const outsideView: OutsideView =
    mood === 'evening'
      ? { ...outside, scene: 'evening', brightness: 0.9, dayScene }
      : mood === 'night'
        ? { ...outside, scene: 'night', brightness: 0.7, dayScene }
        : { ...outside, scene: dayScene, brightness: mood === 'morning' ? 0.85 : 1, dayScene };
  return { lighting: next, outsideView };
}

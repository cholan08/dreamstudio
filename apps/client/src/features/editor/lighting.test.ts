import { describe, expect, it } from 'vitest';
import {
  ceilingGrid,
  downlightIntensity,
  formatHour,
  kelvinToRgb,
  ledIntensity,
  ledUnderPart,
  sunAppearance,
  sunDirection,
} from './lighting';

describe('colour temperature', () => {
  it('is warm (reddish) at 2700 K and close to white at 6500 K', () => {
    const [r, g, b] = kelvinToRgb(2700);
    expect(r).toBe(1);
    expect(b).toBeLessThan(g);
    const daylight = kelvinToRgb(6500);
    expect(daylight.every((channel) => channel > 0.9)).toBe(true);
  });
});

describe('sun', () => {
  it('is highest around 13:00 and low in the evening', () => {
    expect(sunDirection(13, 0).elevationDeg).toBeCloseTo(60, 0);
    expect(sunDirection(19.5, 0).elevationDeg).toBeLessThan(10);
  });

  it('points towards the chosen compass direction', () => {
    const [x, , z] = sunDirection(13, 90).vector; // from the east (+x)
    expect(x).toBeGreaterThan(0.4);
    expect(Math.abs(z)).toBeLessThan(1e-9);
  });

  it('is warmer and weaker when low', () => {
    const noon = sunAppearance(13);
    const dusk = sunAppearance(19.5);
    expect(dusk.temperatureK).toBeLessThan(noon.temperatureK);
    expect(dusk.strength).toBeLessThan(noon.strength);
  });

  it('formats the time of day', () => {
    expect(formatHour(14.25)).toBe('14:15');
    expect(formatHour(6)).toBe('06:00');
  });
});

describe('brightness', () => {
  it('a narrower beam is brighter for the same lumens', () => {
    expect(downlightIntensity({ lumens: 800, beamAngleDeg: 30 })).toBeGreaterThan(
      downlightIntensity({ lumens: 800, beamAngleDeg: 90 }),
    );
  });

  it('an LED strip keeps the same surface brightness when longer (same lm/m)', () => {
    expect(ledIntensity({ lengthM: 1, lumensPerM: 600 })).toBeCloseTo(
      ledIntensity({ lengthM: 3, lumensPerM: 600 }),
    );
  });
});

describe('placement', () => {
  it('puts an LED strip just under a wall cabinet, along its long side', () => {
    const strip = ledUnderPart({ boundsMin: [1, 1.5, 0], boundsMax: [1.3, 2.2, 1.2] });
    expect(strip.rotationYDeg).toBe(90); // longer along z
    expect(strip.lengthM).toBeCloseTo(1.15);
    expect(strip.position[1]).toBeCloseTo(1.495);
    expect(strip.position[0]).toBeCloseTo(1.15);
  });

  it('spreads ceiling lights across the room, away from the walls', () => {
    const lights = ceilingGrid([0, 0, 0], [5, 2.7, 3], 2.68);
    // inside the 0.75 m margins: 3.5 m across → 2 gaps → 3 lights; 1.5 m deep → 1 gap → 2 lights
    expect(lights.length).toBe(3 * 2);
    for (const light of lights) {
      expect(light.position[0]).toBeGreaterThanOrEqual(0.75);
      expect(light.position[0]).toBeLessThanOrEqual(4.25);
      expect(light.position[1]).toBe(2.68);
    }
    expect(new Set(lights.map((light) => light.id)).size).toBe(lights.length);
  });

  it('a small room gets one light in the middle', () => {
    const [only, ...rest] = ceilingGrid([0, 0, 0], [1.4, 2.5, 1.4], 2.48);
    expect(rest).toEqual([]);
    expect(only?.position).toEqual([0.7, 2.48, 0.7]);
  });
});

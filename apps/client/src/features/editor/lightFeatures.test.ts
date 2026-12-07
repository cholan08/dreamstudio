import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIGHTING,
  DEFAULT_OUTSIDE_VIEW,
  type CeilingFeature,
  type LedStrip,
  type Lighting,
  type SceneLight,
} from '@dreamstudio/shared';
import { autoLighting, cabinetStrips, stripForUnit, unitsOfParts } from './cabinetLighting';
import type { ModelInfo, PartInfo, UnitInfo } from './editorStore';
import { kelvinToRgb, LUMEN_SCALE, type Vec3 } from './lighting';
import { makeLight, mountHeightAt, shadeHeight } from './lightFixtures';
import { lightGroupOf, lightRgb, pointIntensity, spotIntensity, switchLevel } from './lightGroups';
import { applyMood } from './lightingMoods';

const closeTo = (actual: number[], expected: number[]) =>
  expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 5));

// ---------------------------------------------------------------------------------------------
// A small kitchen: a wall unit on the back wall (doors facing +z), a base unit on the left wall
// (doors facing +x) and a wall unit without doors on the right wall.

const part = (
  key: string,
  unitId: string,
  type: string,
  min: Vec3,
  max: Vec3,
  extra: Partial<PartInfo> = {},
): PartInfo => ({
  key,
  name: key,
  category: 'S',
  partId: null,
  hiddenByDefault: false,
  sourceMaterialId: null,
  sourceMaterialName: null,
  sizeMm: [(max[0] - min[0]) * 1000, (max[1] - min[1]) * 1000, (max[2] - min[2]) * 1000],
  boundsMin: min,
  boundsMax: max,
  type,
  unitId,
  ...extra,
});

const parts: PartInfo[] = [
  part('u-body', 'U1', 'Upper', [1, 1.5, 0], [2, 2.2, 0.35]),
  part('u-door', 'U1', 'Door', [1, 1.5, 0.35], [2, 2.2, 0.37]),
  part('u-handle', 'U1', 'Door', [1.9, 1.5, 0.37], [1.92, 1.7, 0.4], { hardware: true }),
  // Hidden manufacturing detail far outside the cabinet must not change its size.
  part('u-hole', 'U1', 'Upper', [-5, -5, -5], [10, 10, 10], { hiddenByDefault: true }),
  part('b-body', 'B1', 'Base', [0, 0, 1], [0.58, 0.87, 2.2]),
  part('b-door', 'B1', 'Door', [0.58, 0.12, 1], [0.6, 0.85, 2.2]),
  part('r-body', 'U2', 'Upper', [3.65, 1.5, 1], [4, 2.2, 2]),
];

const units: Record<string, UnitInfo> = {
  U1: { id: 'U1', type: 'Upper', partKeys: ['u-body', 'u-door', 'u-handle', 'u-hole'] },
  B1: { id: 'B1', type: 'Base', partKeys: ['b-body', 'b-door'] },
  U2: { id: 'U2', type: 'Upper', partKeys: ['r-body'] },
};

const kitchen: ModelInfo = {
  parts: Object.fromEntries(parts.map((item) => [item.key, item])),
  sourceMaterials: [],
  roomMin: [0, 0, 0],
  roomMax: [4, 2.7, 3],
  ceilingY: 2.7,
  floorY: 0,
  units,
};

const ceiling = (patch: Partial<CeilingFeature>): CeilingFeature => ({
  id: 'c1',
  template: 'flat',
  center: [2, 1.5],
  rotationYDeg: 0,
  widthM: 4,
  depthM: 3,
  dropM: 0.3,
  borderM: 0.6,
  gapM: 0.06,
  surface: { type: 'color', color: '#ffffff', finish: 'matte' },
  coveLight: { enabled: false, lumensPerM: 500, temperatureK: 3000 },
  ...patch,
});

describe('cabinet lighting', () => {
  it('puts an LED under a wall unit, near the door side, along its long side', () => {
    const strip = stripForUnit(kitchen, units.U1!, 'under')!;
    closeTo(strip.position, [1.5, 1.495, 0.29]);
    expect(strip).toMatchObject({
      type: 'led',
      kind: 'under',
      rotationYDeg: 0,
      lumensPerM: 600,
      temperatureK: 3000,
    });
    expect(strip.lengthM).toBeCloseTo(0.95, 5);
  });

  it('puts strips on top of and inside a wall unit', () => {
    const top = stripForUnit(kitchen, units.U1!, 'top')!;
    closeTo(top.position, [1.5, 2.21, 0.3]);
    expect(top.kind).toBe('top');
    const inside = stripForUnit(kitchen, units.U1!, 'inside')!;
    closeTo(inside.position, [1.5, 2.17, 0.27]);
    expect(inside.lengthM).toBeCloseTo(0.9, 5);
  });

  it('puts the toe-kick LED under the doors, a little behind their face', () => {
    const strip = stripForUnit(kitchen, units.B1!, 'toe')!;
    closeTo(strip.position, [0.57, 0.115, 1.6]);
    expect(strip).toMatchObject({ rotationYDeg: 90, lumensPerM: 300, kind: 'toe' });
    expect(strip.lengthM).toBeCloseTo(1.15, 5);
  });

  it('faces a unit without doors toward the middle of the room', () => {
    const strip = stripForUnit(kitchen, units.U2!, 'under')!;
    closeTo(strip.position, [3.71, 1.495, 1.5]);
    expect(strip.rotationYDeg).toBe(90);
  });

  it('lights every unit of the right kind, or the units of the selected parts', () => {
    expect(cabinetStrips(kitchen, 'under')).toHaveLength(2);
    expect(cabinetStrips(kitchen, 'top')).toHaveLength(2);
    expect(cabinetStrips(kitchen, 'toe')).toHaveLength(1);
    expect(cabinetStrips(kitchen, 'inside')).toHaveLength(3);
    const selected = unitsOfParts(kitchen, ['u-door', 'u-handle', 'b-body', 'not-a-part']);
    expect(selected.map((unit) => unit.id)).toEqual(['U1', 'B1']);
    expect(cabinetStrips(kitchen, 'inside', selected)).toHaveLength(2);
  });

  it('gives no strip to a unit with nothing visible', () => {
    const empty: UnitInfo = { id: 'E', type: 'Upper', partKeys: ['u-hole'] };
    expect(stripForUnit(kitchen, empty, 'under')).toBeNull();
  });

  it('"Light this room for me": downlights 1.5 m apart, LED under wall units, toe-kicks', () => {
    const lights = autoLighting(kitchen, []);
    const downlights = lights.filter((light) => light.type === 'ceiling');
    expect(downlights).toHaveLength(6); // 3 across × 2 deep
    for (const light of downlights) expect(light.position[1]).toBeCloseTo(2.698, 5);
    const strips = lights.filter((light): light is LedStrip => light.type === 'led');
    expect(strips.map((strip) => strip.kind).sort()).toEqual(['toe', 'under', 'under']);
  });

  it('hangs automatic downlights under a false ceiling', () => {
    const lights = autoLighting(kitchen, [ceiling({ template: 'flat', dropM: 0.15 })]);
    for (const light of lights.filter((item) => item.type === 'ceiling')) {
      expect(light.position[1]).toBeCloseTo(2.548, 5);
    }
  });
});

describe('light fixtures', () => {
  it('mounts at the room ceiling, or under a false ceiling', () => {
    expect(mountHeightAt(1, 1, 2.7, [])).toBe(2.7);
    const flat = ceiling({ template: 'flat', widthM: 2, depthM: 2, dropM: 0.15 });
    expect(mountHeightAt(2, 1.5, 2.7, [flat])).toBeCloseTo(2.55, 5);
    expect(mountHeightAt(0.5, 1.5, 2.7, [flat])).toBe(2.7); // beside it
  });

  it('knows the open middle of a border ceiling', () => {
    const border = ceiling({ template: 'border', borderM: 0.6, dropM: 0.3 });
    expect(mountHeightAt(0.3, 1.5, 2.7, [border])).toBeCloseTo(2.4, 5); // in the border
    expect(mountHeightAt(2, 1.5, 2.7, [border])).toBe(2.7); // open middle
  });

  it('knows the two steps of a tray ceiling', () => {
    const tray = ceiling({ template: 'tray', borderM: 0.5, dropM: 0.3 });
    expect(mountHeightAt(0.4, 1.5, 2.7, [tray])).toBeCloseTo(2.4, 5); // outer step
    expect(mountHeightAt(0.7, 1.5, 2.7, [tray])).toBeCloseTo(2.55, 5); // inner step
    expect(mountHeightAt(2, 1.5, 2.7, [tray])).toBe(2.7); // middle
  });

  it('follows a turned false ceiling', () => {
    // 3 m × 1 m, turned 90°: it now runs along z.
    const turned = ceiling({ widthM: 3, depthM: 1, dropM: 0.2, rotationYDeg: 90 });
    expect(mountHeightAt(2, 2.7, 2.7, [turned])).toBeCloseTo(2.5, 5);
    expect(mountHeightAt(3.2, 1.5, 2.7, [turned])).toBe(2.7);
  });

  it('makes downlights just under the ceiling', () => {
    const light = makeLight('square', [1, 2.7, 1], { floorY: 0 });
    expect(light).toMatchObject({ type: 'ceiling', style: 'square', lumens: 800 });
    closeTo(light.position, [1, 2.698, 1]);
  });

  it('hangs a pendant with its shade bottom 1.65 m above the floor, below the ceiling', () => {
    const pendant = makeLight('pendant', [1, 2.7, 1], { floorY: 0 });
    if (pendant.type !== 'pendant') throw new Error('not a pendant');
    expect(pendant.position[1] - shadeHeight(pendant)).toBeCloseTo(1.65, 5);
    const low = makeLight('pendant', [1, 1.9, 1], { floorY: 0 });
    expect(low.position[1]).toBeCloseTo(1.7, 5);
  });

  it('puts a wall light on the wall, facing the room, at a sensible height', () => {
    const high = makeLight('wall', [0, 3, 1], { floorY: 0, normal: [1, 0, 0] });
    expect(high).toMatchObject({ type: 'wall', rotationYDeg: 90, style: 'updown' });
    closeTo(high.position, [0.04, 2.4, 1]);
    const low = makeLight('wall', [1, 0.5, 3], { floorY: 0, normal: [0, 0, -1] });
    if (low.type !== 'wall') throw new Error('not a wall light');
    closeTo(low.position, [1, 1.2, 2.96]);
    expect(Math.abs(low.rotationYDeg)).toBe(180);
  });

  it('stands lamps where they were placed', () => {
    const lamp = makeLight('table-lamp', [1, 0.9, 1], { floorY: 0 });
    expect(lamp).toMatchObject({ type: 'lamp', style: 'table', position: [1, 0.9, 1] });
  });
});

describe('light groups', () => {
  const led = (kind?: LedStrip['kind']): SceneLight => ({
    id: 'l',
    type: 'led',
    position: [0, 0, 0],
    rotationYDeg: 0,
    lengthM: 1,
    lumensPerM: 600,
    temperatureK: 3000,
    ...(kind ? { kind } : {}),
  });

  it('puts every light on a switch', () => {
    expect(lightGroupOf(makeLight('round', [0, 2.7, 0], { floorY: 0 }))).toBe('ceiling');
    expect(lightGroupOf(makeLight('track', [0, 2.7, 0], { floorY: 0 }))).toBe('ceiling');
    expect(lightGroupOf(makeLight('pendant', [0, 2.7, 0], { floorY: 0 }))).toBe('pendant');
    expect(lightGroupOf(makeLight('floor-lamp', [0, 0, 0], { floorY: 0 }))).toBe('lamp');
    expect(lightGroupOf(led())).toBe('under'); // strips from before switches existed
    expect(lightGroupOf(led('toe'))).toBe('toe');
  });

  it('reads switch levels: on at full when never touched, 0 when off', () => {
    expect(switchLevel({}, 'ceiling')).toBe(1);
    expect(switchLevel({ switches: { ceiling: { on: false, dim: 0.5 } } }, 'ceiling')).toBe(0);
    expect(switchLevel({ switches: { ceiling: { on: true, dim: 0.4 } } }, 'ceiling')).toBe(0.4);
    expect(switchLevel({ switches: { ceiling: { on: false, dim: 1 } } }, 'toe')).toBe(1);
  });

  it('uses a coloured LED colour, else the white temperature', () => {
    expect(lightRgb({ temperatureK: 3000, color: '#ff8000' })).toEqual([1, 128 / 255, 0]);
    expect(lightRgb({ temperatureK: 3000 })).toEqual(kelvinToRgb(3000));
  });

  it('spreads the same lumens over a wider beam more thinly', () => {
    expect(pointIntensity(1000)).toBeCloseTo((1000 / (4 * Math.PI)) * LUMEN_SCALE, 8);
    expect(spotIntensity(800, 30)).toBeGreaterThan(spotIntensity(800, 60));
  });
});

describe('light moods', () => {
  const lighting: Lighting = {
    ...DEFAULT_LIGHTING,
    shadows: false,
    lights: [makeLight('round', [1, 2.7, 1], { floorY: 0 })],
  };

  it('night: sky dark, sun off, every light on (ceiling slightly dimmed)', () => {
    const { lighting: night } = applyMood('night', lighting, DEFAULT_OUTSIDE_VIEW);
    expect(night).toMatchObject({
      mood: 'night',
      environment: { preset: 'night' },
      sun: { enabled: false, azimuthDeg: DEFAULT_LIGHTING.sun.azimuthDeg },
      shadows: false, // the designer's setting stays
      lights: lighting.lights,
    });
    expect(night.switches?.ceiling).toEqual({ on: true, dim: 0.85 });
    expect(night.switches?.toe).toEqual({ on: true, dim: 1 });
  });

  it('morning and day switch the lights off and bring the sun back', () => {
    for (const mood of ['morning', 'day'] as const) {
      const { lighting: next } = applyMood(mood, lighting, DEFAULT_OUTSIDE_VIEW);
      expect(next.sun.enabled).toBe(true);
      expect(Object.values(next.switches ?? {}).every((state) => !state.on)).toBe(true);
    }
  });

  it('leaves the outside alone when there is no view outside', () => {
    expect(applyMood('night', lighting, DEFAULT_OUTSIDE_VIEW).outsideView).toEqual(
      DEFAULT_OUTSIDE_VIEW,
    );
  });

  it('turns the view outside to evening and night, then back to the chosen daytime scene', () => {
    const city = { scene: 'city', rotationDeg: 40, brightness: 1 } as const;
    const evening = applyMood('evening', lighting, city).outsideView;
    expect(evening).toEqual({
      scene: 'evening',
      rotationDeg: 40,
      brightness: 0.9,
      dayScene: 'city',
    });
    const night = applyMood('night', lighting, evening).outsideView;
    expect(night).toMatchObject({ scene: 'night', dayScene: 'city' });
    expect(applyMood('day', lighting, night).outsideView).toMatchObject({
      scene: 'city',
      brightness: 1,
    });
  });

  it('falls back to the garden when no daytime scene was ever chosen', () => {
    const dusk = { scene: 'evening', rotationDeg: 0, brightness: 1 } as const;
    expect(applyMood('morning', lighting, dusk).outsideView).toMatchObject({
      scene: 'garden',
      brightness: 0.85,
    });
  });
});

import { describe, expect, it } from 'vitest';
import { analyzeUnits, doorMotion, parseCvName, type UnitPart } from './units';

/** Parts shaped like the sample kitchen: Room → Wall → run → cabinet → (body, shelf, doors). */
function kitchen(): UnitPart[] {
  const part = (key: string, name: string, path: string[]): UnitPart => {
    const info = parseCvName(name);
    return { key, category: info.category, type: info.type, hardware: info.hardware, path };
  };
  const room = 'PA_room';
  const wall = [room, 'PA_wall'];
  const run = [...wall, 'PA_run'];
  const cab = [...run, 'PA_cab1'];
  const doors = [...cab, 'PA_doors'];
  const door1 = [...doors, 'PA_d1', 'PA_d1i'];
  const door2 = [...doors, 'PA_d2', 'PA_d2i'];
  return [
    part('wall', 'N_WALL-Sh1_Wall_Wall_Room_1a', wall),
    part('lu', 'N_LU-Sh2_Base_Cabinet_Assembly_274a', [...cab, 'PA_body', 'PA_lu']),
    part('lu-band', 'N_BNDIN-Sh3_Base_Cabinet_Assembly_275a', [...cab, 'PA_body', 'PA_lu', 'PA_b']),
    part('shelf', 'N_AS-Sh4_Base_Cabinet_Assembly_371a', [...cab, 'PA_shelves', 'PA_as']),
    part('h1', 'N_CHROME-Sh5_Base_Cabinet_Widget_Layer0steel_377a', [...door1, 'PA_h1']),
    part('d1', 'N_S_DSLAB-Sh6_Door_Door_379a', [...door1, 'PA_p1']),
    part('d1-band', 'N_DBAND-Sh7_Door_Door_380a', [...door1, 'PA_p1', 'PA_e1']),
    part('h2', 'N_CHROME-Sh8_Base_Cabinet_Widget_Layer0steel_386a', [...door2, 'PA_h2']),
    part('d2', 'N_S_DSLAB-Sh9_Door_Door_388a', [...door2, 'PA_p2']),
    part('top', 'N_CT-ShA_Top_CounterTop_CounterTop_1135a', [...run, 'PA_ct', 'PA_cti']),
    part('floor', 'N_FLOOR-ShB_Floor_Floor_Room_1a', [room, 'PA_floor']),
  ];
}

describe('parseCvName', () => {
  it('reads type, kind and hardware from Cabinet Vision names', () => {
    expect(parseCvName('N_CHROME-Sh5_Base_Cabinet_Widget_Layer0steel_377a')).toEqual({
      category: 'CHROME',
      type: 'Base',
      kind: 'Cabinet',
      hardware: true,
    });
    expect(parseCvName('N_S_DSLAB-Sh6_Door_Door_379a')).toMatchObject({
      category: 'S_DSLAB',
      type: 'Door',
      hardware: false,
    });
    expect(parseCvName('Layer 7')).toMatchObject({ category: 'UNKNOWN', type: null });
  });
});

describe('analyzeUnits', () => {
  it('finds the whole cabinet two levels below its wall', () => {
    const { unitOf, units, unitTypes } = analyzeUnits(kitchen());
    for (const key of ['lu', 'lu-band', 'shelf', 'h1', 'd1', 'd1-band', 'h2', 'd2']) {
      expect(unitOf.get(key)).toBe('PA_cab1');
    }
    expect(unitTypes.get('PA_cab1')).toBe('Base');
    expect(unitOf.get('top')).toBe('PA_ct');
    expect(unitTypes.get('PA_ct')).toBe('Top');
    // Walls and floors are not units.
    expect(unitOf.has('wall')).toBe(false);
    expect(unitOf.has('floor')).toBe(false);
    expect(units.get('PA_cab1')).toHaveLength(8);
  });

  it('ignores hidden drill holes when deciding what a unit is', () => {
    const parts = kitchen();
    const cab = parts.find((part) => part.key === 'lu')!.path.slice(0, 4);
    for (let i = 0; i < 20; i++) {
      parts.push({
        key: `hole${i}`,
        category: 'HOLE',
        type: 'Molding',
        hardware: false,
        path: [...cab, 'PA_body', `PA_hole${i}`],
        hidden: true,
      });
    }
    const { unitTypes, doors } = analyzeUnits(parts);
    expect(unitTypes.get('PA_cab1')).toBe('Base');
    expect(doors.size).toBe(2);
  });

  it('finds each door with its banding and handle', () => {
    const { doors, doorOf } = analyzeUnits(kitchen());
    expect(doors.size).toBe(2);
    expect(doorOf.get('d1')).toBe('PA_d1');
    expect(doorOf.get('d1-band')).toBe('PA_d1');
    expect(doorOf.get('h1')).toBe('PA_d1');
    expect(doorOf.get('d2')).toBe('PA_d2');
    expect(doorOf.has('lu')).toBe(false);
  });
});

describe('doorMotion', () => {
  // A base-cabinet door 0.4 m wide (x), 0.7 m high, 18 mm thick (z), front facing +z.
  const panel = {
    min: [0, 0.1, 0.56] as [number, number, number],
    max: [0.4, 0.8, 0.578] as [number, number, number],
  };
  const unit = {
    min: [0, 0, 0] as [number, number, number],
    max: [0.8, 0.87, 0.578] as [number, number, number],
  };

  it('hinges on the side away from the handle and swings outwards', () => {
    const handle = {
      min: [0.35, 0.7, 0.58] as [number, number, number],
      max: [0.37, 0.78, 0.6] as [number, number, number],
    };
    const motion = doorMotion(panel, handle, unit, [2, 1, 2]);
    expect(motion.type).toBe('swing');
    expect(motion.pivot[0]).toBe(0); // hinge on the left
    expect(motion.pivot[2]).toBeCloseTo(0.578); // on the outer face
    // The free (right) edge moves towards +z when opening.
    const angle = motion.angle;
    const freeZ = -Math.sin(angle) * 0.4;
    expect(freeZ).toBeGreaterThan(0);
  });

  it('without a handle, a door on the left half hinges left', () => {
    expect(doorMotion(panel, null, unit, [2, 1, 2]).pivot[0]).toBe(0);
    const right = {
      min: [0.4, 0.1, 0.56] as [number, number, number],
      max: [0.8, 0.8, 0.578] as [number, number, number],
    };
    expect(doorMotion(right, null, unit, [2, 1, 2]).pivot[0]).toBe(0.8);
  });

  it('a wall-cabinet door with the handle at the bottom middle lifts up', () => {
    const wallUnit = {
      min: [0, 1.5, 0] as [number, number, number],
      max: [0.8, 2.2, 0.35] as [number, number, number],
    };
    const flap = {
      min: [0, 1.5, 0.332] as [number, number, number],
      max: [0.8, 2.2, 0.35] as [number, number, number],
    };
    const handle = {
      min: [0.35, 1.52, 0.35] as [number, number, number],
      max: [0.45, 1.55, 0.37] as [number, number, number],
    };
    const motion = doorMotion(flap, handle, wallUnit, [2, 1, 2]);
    expect(motion.type).toBe('flap');
    expect(motion.pivot[1]).toBe(2.2);
  });
});

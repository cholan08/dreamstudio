import { beforeEach, describe, expect, it } from 'vitest';
import type { AssistantCommand, LibraryMaterial, LibraryModel } from '@dreamstudio/shared';
import { ceilingForRoom, makeCeiling } from '../editor/ceilings';
import { useEditorStore, type ModelInfo, type PartInfo } from '../editor/editorStore';
import { freeFloorSpot } from '../editor/furniture';
import { selectionGroups } from '../editor/selectionGroups';
import { runAssistantCommands } from './assistantRunner';
import { sceneSummary } from './sceneSummary';

const part = (key: string, patch: Partial<PartInfo>): PartInfo => ({
  key,
  name: key,
  category: 'BT',
  partId: null,
  hiddenByDefault: false,
  sourceMaterialId: 'M-white',
  sourceMaterialName: 'White Board',
  sizeMm: [600, 720, 600],
  boundsMin: [0, 0, 0],
  boundsMax: [1, 1, 1],
  ...patch,
});

/** A 5 × 4 m room with one base cabinet (door + body) against the back wall. */
const model: ModelInfo = {
  parts: {
    door1: part('door1', {
      type: 'Door',
      unitId: 'u1',
      boundsMin: [1, 0.1, 0.58],
      boundsMax: [1.6, 0.8, 0.6],
    }),
    body1: part('body1', {
      type: 'Base',
      unitId: 'u1',
      boundsMin: [1, 0, 0],
      boundsMax: [1.6, 0.8, 0.58],
    }),
    wall: part('wall', {
      category: 'WALL',
      sourceMaterialId: 'M-paint',
      sourceMaterialName: 'Paint',
      boundsMin: [0, 0, -0.1],
      boundsMax: [5, 2.7, 0],
    }),
  },
  sourceMaterials: [
    { id: 'M-white', name: 'White Board', color: '#ffffff', previewUrl: null, transparent: false },
    { id: 'M-paint', name: 'Paint', color: '#eeeeee', previewUrl: null, transparent: false },
  ],
  roomMin: [0, 0, -0.1],
  roomMax: [5, 2.7, 4],
  interiorMin: [0, 0, 0],
  interiorMax: [5, 2.7, 4],
  ceilingY: 2.7,
  floorY: 0,
  units: { u1: { id: 'u1', type: 'Base', partKeys: ['door1', 'body1'] } },
};

const OAK = '11111111-1111-4111-8111-111111111111';
const oak = { id: OAK, name: 'Oak Natural' } as LibraryMaterial;
const plant = { id: 'plant', name: 'Plant', sizeMm: [400, 1200, 400] } as LibraryModel;

const command = (patch: Partial<AssistantCommand>): AssistantCommand => ({
  action: 'lightRoom',
  target: null,
  materialId: null,
  color: null,
  finish: null,
  mood: null,
  group: null,
  on: null,
  dim: null,
  cabinetLights: null,
  ceiling: null,
  outsideScene: null,
  modelId: null,
  ...patch,
});

const store = () => useEditorStore.getState();
const groups = () => selectionGroups(model, {});

describe('design assistant', () => {
  beforeEach(() => {
    store().load('import-1');
    store().setModel(model);
    store().setAliases([]);
    store().setLibrary([oak]);
    store().setFurnitureLibrary([plant]);
  });

  it('runs mixed commands as one undo step and skips what cannot be done', () => {
    const { results, changed } = runAssistantCommands(
      [
        command({ action: 'material', target: 'base-doors', materialId: OAK }),
        command({ action: 'colour', target: 'walls', color: '#f0e6d8', finish: 'matte' }),
        command({ action: 'mood', mood: 'evening' }),
        command({ action: 'switch', group: 'pendant', on: true, dim: 0.4 }),
        command({ action: 'placeFurniture', modelId: 'plant' }),
        command({ action: 'material', target: 'upper-doors', materialId: OAK }),
        command({ action: 'material', target: 'walls', materialId: 'gone' }),
      ],
      groups(),
    );
    expect(changed).toBe(true);
    expect(results.filter((result) => result.done)).toHaveLength(5);
    expect(results.filter((result) => !result.done).map((result) => result.note)).toEqual([
      'This room has no such parts.',
      'That material is no longer in the library.',
    ]);
    expect(store().assignments.door1).toEqual({ type: 'library', materialId: OAK });
    expect(store().assignments.wall).toMatchObject({ type: 'color', color: '#f0e6d8' });
    expect(store().lighting.switches?.pendant).toEqual({ on: true, dim: 0.4 });
    expect(store().furniture).toHaveLength(1);
    expect(store().past).toHaveLength(1);

    store().undo();
    expect(store().assignments).toEqual({});
    expect(store().furniture).toEqual([]);
    expect(store().lighting.mood).toBeUndefined();
    expect(store().outsideView.scene).toBe('none');
  });

  it('changes nothing (and adds no undo step) when every command is skipped', () => {
    const { changed } = runAssistantCommands(
      [command({ action: 'material', target: 'selection', materialId: OAK })],
      groups(),
    );
    expect(changed).toBe(false);
    expect(store().past).toHaveLength(0);
  });

  it('applyBatch puts everything back when something throws', () => {
    expect(() =>
      store().applyBatch(() => {
        store().assign(['door1'], { type: 'library', materialId: OAK });
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(store().assignments).toEqual({});
    expect(store().past).toHaveLength(0);
  });

  it('a ceiling command changes the existing ceiling instead of stacking a second one', () => {
    runAssistantCommands([command({ action: 'ceiling', ceiling: 'flat' })], groups());
    expect(store().ceilings).toHaveLength(1);
    runAssistantCommands([command({ action: 'ceiling', ceiling: 'border' })], groups());
    expect(store().ceilings).toHaveLength(1);
    expect(store().ceilings[0]?.template).toBe('border');
  });

  it('summarizes the room with each group’s current look', () => {
    store().assign(['door1'], { type: 'library', materialId: OAK });
    const state = store();
    const scene = sceneSummary({
      model,
      work: state,
      selected: ['door1'],
      library: state.library,
      aliases: state.aliases,
      furnitureLibrary: state.furnitureLibrary,
      groups: groups(),
    });
    expect(scene.units).toEqual({ base: 1, upper: 0, tall: 0, appliances: 0 });
    expect(scene.groups.find((group) => group.id === 'base-doors')?.material).toBe(
      'Oak Natural (library)',
    );
    expect(scene.groups.find((group) => group.id === 'walls')?.material).toBe(
      'Paint (from the design)',
    );
    expect(scene.selection).toEqual({ parts: 1, description: 'parts of 1 cabinet' });
    expect(scene.roomSizeM).toEqual([5, 2.7, 4]);
  });
});

describe('freeFloorSpot', () => {
  it('finds a spot near the middle that keeps clear of cabinets', () => {
    const blocked = {
      ...model,
      parts: {
        island: part('island', { boundsMin: [2, 0, 1.5], boundsMax: [3, 0.9, 2.5] }),
      },
    };
    const spot = freeFloorSpot(blocked, [], [0.4, 0.4]);
    expect(spot).not.toBeNull();
    const [x, y, z] = spot!;
    expect(y).toBe(0);
    const inside = x + 0.2 > 2 && x - 0.2 < 3 && z + 0.2 > 1.5 && z - 0.2 < 2.5;
    expect(inside).toBe(false);
  });

  it('ignores wall units and keeps away from other furniture', () => {
    const wallUnit = {
      ...model,
      parts: { upper: part('upper', { boundsMin: [0, 1.5, 0], boundsMax: [5, 2.2, 4] }) },
    };
    const first = freeFloorSpot(wallUnit, [], [0.4, 0.4])!;
    expect(first[0]).toBeCloseTo(2.5, 1);
    const second = freeFloorSpot(wallUnit, [{ position: first, sizeM: [0.4, 0.4] }], [0.4, 0.4])!;
    expect(Math.hypot(second[0] - first[0], second[2] - first[2])).toBeGreaterThanOrEqual(0.5);
  });

  it('returns null when nothing fits', () => {
    expect(freeFloorSpot(model, [], [6, 6])).toBeNull();
  });
});

describe('ceilingForRoom', () => {
  const room = { minX: 0, minZ: 0, maxX: 5, maxZ: 4 };
  it('adds a ceiling when there is none, changes it when there is one', () => {
    const first = ceilingForRoom('flat', [2.5, 2], room, []);
    expect('add' in first).toBe(true);
    const existing = makeCeiling('flat', [2.5, 2], [0, 0, 0], [5, 0, 4]);
    const second = ceilingForRoom('tray', [2.5, 2], room, [existing]);
    expect('change' in second && second.change.id).toBe(existing.id);
  });
});

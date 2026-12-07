import { beforeEach, describe, expect, it } from 'vitest';
import type { LibraryModel, PlacedObject } from '@dreamstudio/shared';
import { useEditorStore } from './editorStore';
import { duplicatePosition, normalizeDeg, placementPoint } from './furniture';

const close = (actual: number[] | null, expected: number[]) => {
  expect(actual).not.toBeNull();
  actual!.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 6));
};

describe('placementPoint', () => {
  const ray = {
    origin: [0, 2, 5] as [number, number, number],
    direction: [0, -0.6, -0.8] as [number, number, number],
  };

  it('puts the object on an upward surface that was clicked (counter, table)', () => {
    expect(placementPoint({ point: [1, 0.9, 0.3], normalY: 1 }, ray, 0)).toEqual([1, 0.9, 0.3]);
  });

  it('puts it on the floor in front of a clicked wall', () => {
    // Ray goes toward -z; the object lands 0.3 m back toward the camera (+z).
    close(placementPoint({ point: [1, 1.2, 0], normalY: 0 }, ray, 0), [1, 0, 0.3]);
  });

  it('uses the ray and the floor when nothing was hit', () => {
    // From y=2 going down 0.6 per unit: floor (y=0) after t=10/3 → z = 5 - 0.8·10/3.
    close(placementPoint(null, ray, 0), [0, 0, 5 - (0.8 * 10) / 3]);
  });

  it('gives nothing when looking up at the sky', () => {
    expect(placementPoint(null, { origin: [0, 1, 0], direction: [0, 0.5, -0.8] }, 0)).toBeNull();
  });
});

describe('normalizeDeg', () => {
  it('keeps angles between -180 and 180', () => {
    expect(normalizeDeg(0)).toBe(0);
    expect(normalizeDeg(270)).toBe(-90);
    expect(normalizeDeg(-270)).toBe(90);
    expect(normalizeDeg(180)).toBe(180);
    expect(normalizeDeg(-180)).toBe(180);
    expect(normalizeDeg(720 + 45)).toBe(45);
  });
});

describe('duplicatePosition', () => {
  const object: PlacedObject = { id: 'a', modelId: 'm', position: [1, 0, 2], rotationYDeg: 0 };

  it('places the copy beside the original along its width', () => {
    close(duplicatePosition(object, 0.5), [1.55, 0, 2]);
  });

  it('follows the object’s turn', () => {
    // Turned 90° left: its width runs along -z.
    close(duplicatePosition({ ...object, rotationYDeg: 90 }, 0.5), [1, 0, 1.45]);
  });
});

const CHAIR = '33333333-3333-4333-8333-333333333333';
const chair: LibraryModel = {
  id: CHAIR,
  name: 'Chair',
  category: 'SEATING',
  sizeMm: [450, 900, 500],
  hasThumbnail: false,
  source: 'Test',
  license: 'CC0',
  archived: false,
  updatedAt: '2026-11-30T00:00:00.000Z',
};
const store = () => useEditorStore.getState();

const selectedObjectId = () =>
  store().selectedItem?.kind === 'object' ? store().selectedItem!.id : null;

describe('furniture in the editor store', () => {
  beforeEach(() => {
    store().load('import-1');
    store().setFurnitureLibrary([chair]);
  });

  it('places a picked model with the next click and selects it', () => {
    store().startPlacing({ kind: 'object', modelId: CHAIR });
    expect(store().placing).toEqual({ kind: 'object', modelId: CHAIR });
    store().placeObject(CHAIR, [1, 0, 1]);
    const [placed] = store().furniture;
    expect(placed).toMatchObject({ modelId: CHAIR, position: [1, 0, 1], rotationYDeg: 0 });
    expect(selectedObjectId()).toBe(placed!.id);
    expect(store().placing).toBeNull();
    expect(store().revision).toBe(1);
  });

  it('undoes and redoes placing, moving and removing', () => {
    store().placeObject(CHAIR, [1, 0, 1]);
    const id = store().furniture[0]!.id;
    store().updateObject(id, { position: [2, 0, 1], rotationYDeg: 90 });
    store().removeItem({ kind: 'object', id });
    expect(store().furniture).toHaveLength(0);
    expect(selectedObjectId()).toBeNull();

    store().undo();
    expect(store().furniture[0]).toMatchObject({ position: [2, 0, 1], rotationYDeg: 90 });
    store().undo();
    expect(store().furniture[0]).toMatchObject({ position: [1, 0, 1], rotationYDeg: 0 });
    store().undo();
    expect(store().furniture).toHaveLength(0);
    store().redo();
    expect(store().furniture).toHaveLength(1);
  });

  it('drops the selection when undo removes the selected object', () => {
    store().placeObject(CHAIR, [1, 0, 1]);
    expect(selectedObjectId()).not.toBeNull();
    store().undo();
    expect(selectedObjectId()).toBeNull();
  });

  it('makes one undo step from typing in a number field', () => {
    store().placeObject(CHAIR, [1, 0, 1]);
    const id = store().furniture[0]!.id;
    store().updateObject(id, { rotationYDeg: 1 }, 'turn');
    store().updateObject(id, { rotationYDeg: 15 }, 'turn');
    store().updateObject(id, { rotationYDeg: 150 }, 'turn');
    store().undo();
    expect(store().furniture[0]!.rotationYDeg).toBe(0);
  });

  it('duplicates next to the original and selects the copy', () => {
    store().placeObject(CHAIR, [1, 0, 1]);
    store().duplicateItem({ kind: 'object', id: store().furniture[0]!.id });
    expect(store().furniture).toHaveLength(2);
    const copy = store().furniture[1]!;
    expect(copy.position[0]).toBeCloseTo(1.5); // 0.45 m wide + 5 cm gap
    expect(selectedObjectId()).toBe(copy.id);
  });

  it('keeps one kind of selection: an item or parts', () => {
    store().placeObject(CHAIR, [1, 0, 1]);
    const id = store().furniture[0]!.id;
    store().selectItem({ kind: 'object', id });
    store().select(['door']);
    expect(selectedObjectId()).toBeNull();
    store().selectItem({ kind: 'object', id });
    expect(store().selected).toEqual([]);
  });

  it('changes size and material slots as undo steps', () => {
    store().placeObject(CHAIR, [1, 0, 1]);
    const id = store().furniture[0]!.id;
    store().updateObject(id, { scale: 1.2 });
    store().updateObject(id, {
      materials: { Fabric: { type: 'color', color: '#336699', finish: 'matte' } },
    });
    expect(store().furniture[0]).toMatchObject({ scale: 1.2, materials: { Fabric: {} } });
    store().undo();
    expect(store().furniture[0]!.materials).toBeUndefined();
  });

  it('loads saved furniture with a version', () => {
    const saved: PlacedObject[] = [
      { id: 'x', modelId: CHAIR, position: [0, 0, 0], rotationYDeg: 45 },
    ];
    store().load('import-2', { furniture: saved });
    expect(store().furniture).toEqual(saved);
    expect(store().past).toHaveLength(0);
  });
});

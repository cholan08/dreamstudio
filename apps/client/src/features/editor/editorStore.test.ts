import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_LIGHTING, type MaterialAlias, type SceneLight } from '@dreamstudio/shared';
import { aliasFor, effectiveMaterialKey, useEditorStore, type ModelInfo } from './editorStore';
import { makeCeilingLight } from './lighting';

const model: ModelInfo = {
  parts: {
    door: {
      key: 'door',
      name: 'door',
      category: 'S_DSLAB',
      partId: null,
      hiddenByDefault: false,
      sourceMaterialId: 'M-wood',
      sourceMaterialName: '8355 Sf Leon Wood Light',
      sizeMm: [600, 720, 18],
      boundsMin: [0, 0, 0],
      boundsMax: [0.6, 0.72, 0.018],
    },
    top: {
      key: 'top',
      name: 'top',
      category: 'CT',
      partId: null,
      hiddenByDefault: false,
      sourceMaterialId: 'M-stone',
      sourceMaterialName: 'Stellar Snow',
      sizeMm: [2400, 30, 600],
      boundsMin: [0, 0.87, 0],
      boundsMax: [2.4, 0.9, 0.6],
    },
  },
  sourceMaterials: [],
  roomMin: [0, 0, 0],
  roomMax: [5, 2.7, 4],
  ceilingY: 2.7,
  floorY: 0,
};

const green = { type: 'color', color: '#9aa894', finish: 'matte' } as const;
const OAK = '11111111-1111-4111-8111-111111111111';
const WALNUT = '22222222-2222-4222-8222-222222222222';
const oak = { type: 'library', materialId: OAK } as const;
const alias = (sourceName: string, materialId: string): MaterialAlias => ({
  id: `alias-${sourceName}`,
  sourceName,
  materialId,
  createdAt: '2026-11-30T00:00:00.000Z',
});
const store = () => useEditorStore.getState();

describe('editor store', () => {
  beforeEach(() => {
    store().load('import-1', {});
    store().setModel(model);
    store().setAliases([]);
  });

  it('assigns a material and counts it as an unsaved change', () => {
    store().assign(['door'], green);
    expect(store().assignments).toEqual({ door: green });
    expect(store().revision).not.toBe(store().savedRevision);
  });

  it('undoes and redoes', () => {
    store().assign(['door'], green);
    store().assign(['door', 'top'], { type: 'source', materialId: 'M-stone' });
    // top already has M-stone, so only the door changed in the second step
    expect(store().assignments).toEqual({ door: { type: 'source', materialId: 'M-stone' } });

    store().undo();
    expect(store().assignments).toEqual({ door: green });
    store().undo();
    expect(store().assignments).toEqual({});
    store().undo(); // nothing left: no error
    store().redo();
    expect(store().assignments).toEqual({ door: green });
  });

  it('treats choosing the original material as a reset', () => {
    store().assign(['door'], green);
    store().assign(['door'], { type: 'source', materialId: 'M-wood' });
    expect(store().assignments).toEqual({});
  });

  it('ignores a change that changes nothing (no extra undo step)', () => {
    store().assign(['door'], green);
    const steps = store().past.length;
    store().assign(['door'], { ...green });
    expect(store().past.length).toBe(steps);
  });

  it('a new change clears redo', () => {
    store().assign(['door'], green);
    store().undo();
    store().assign(['top'], green);
    expect(store().future).toEqual([]);
  });

  it('loading another version resets history and selection', () => {
    store().assign(['door'], green);
    store().select(['door']);
    store().load('import-2', { top: green });
    expect(store()).toMatchObject({
      importId: 'import-2',
      past: [],
      future: [],
      selected: [],
      revision: 0,
      savedRevision: 0,
    });
  });

  it('marks saved only up to the saved revision', () => {
    store().assign(['door'], green);
    const savedAt = store().revision;
    store().assign(['top'], green);
    store().markSaved(savedAt);
    expect(store().savedRevision).toBe(savedAt);
    expect(store().revision).toBeGreaterThan(savedAt);
  });

  it('toggles selection with Shift+click behaviour', () => {
    store().toggleSelect('door');
    store().toggleSelect('top');
    expect(store().selected).toEqual(['door', 'top']);
    store().toggleSelect('door');
    expect(store().selected).toEqual(['top']);
  });

  describe('library and remembered choices', () => {
    it('assigns library materials like any other', () => {
      store().assign(['door'], oak);
      expect(store().assignments).toEqual({ door: oak });
    });

    it('matches remembered choices by normalized Cabinet Vision name', () => {
      store().setAliases([alias('8355 sf leon wood light', OAK)]);
      expect(aliasFor(model.parts.door, store().aliases)).toBe(OAK);
      expect(aliasFor(model.parts.top, store().aliases)).toBeUndefined();
    });

    it('needs no entry when choosing the remembered material', () => {
      store().setAliases([alias('8355 sf leon wood light', OAK)]);
      store().assign(['door'], oak);
      expect(store().assignments).toEqual({});
    });

    it('keeps an explicit "original" choice when a remembered one exists', () => {
      store().setAliases([alias('8355 sf leon wood light', OAK)]);
      store().assign(['door'], { type: 'source', materialId: 'M-wood' });
      expect(store().assignments).toEqual({ door: { type: 'source', materialId: 'M-wood' } });
    });

    it('a different library material overrides the remembered one', () => {
      store().setAliases([alias('8355 sf leon wood light', OAK)]);
      store().assign(['door'], { type: 'library', materialId: WALNUT });
      expect(store().assignments).toEqual({ door: { type: 'library', materialId: WALNUT } });
    });
  });
});

describe('effectiveMaterialKey', () => {
  it('compares original and chosen materials the same way', () => {
    expect(effectiveMaterialKey(undefined, 'M-wood')).toBe(
      effectiveMaterialKey({ type: 'source', materialId: 'M-wood' }, 'M-other'),
    );
    expect(effectiveMaterialKey({ ...green, color: '#9AA894' }, null)).toBe(
      effectiveMaterialKey(green, null),
    );
  });

  it('counts a remembered material as that library material', () => {
    expect(effectiveMaterialKey(undefined, 'M-wood', OAK)).toBe(effectiveMaterialKey(oak, 'M-x'));
    expect(effectiveMaterialKey(green, 'M-wood', OAK)).not.toBe(effectiveMaterialKey(oak, 'M-x'));
  });
});

describe('lighting in the editor store', () => {
  beforeEach(() => {
    store().load('import-1', {});
    store().setModel(model);
  });

  it('starts with the default lighting when a scene has none saved', () => {
    expect(store().lighting).toEqual(DEFAULT_LIGHTING);
  });

  it('undoes lighting and material changes in order', () => {
    store().assign(['door'], green);
    store().updateLighting((l) => ({ ...l, shadows: false }));
    store().undo();
    expect(store().lighting.shadows).toBe(true);
    expect(store().assignments).toEqual({ door: green });
    store().undo();
    expect(store().assignments).toEqual({});
    store().redo();
    store().redo();
    expect(store().lighting.shadows).toBe(false);
  });

  it('makes one undo step from a quick series of slider moves', () => {
    for (const exposure of [1.1, 1.2, 1.3, 1.4]) {
      store().updateLighting((l) => ({ ...l, exposure }), 'exposure');
    }
    expect(store().past.length).toBe(1);
    expect(store().lighting.exposure).toBe(1.4);
    store().undo();
    expect(store().lighting.exposure).toBe(1);
  });

  it('adds, edits, and removes lights (and selects the new one)', () => {
    const light = makeCeilingLight([1, 2.68, 1]);
    store().addLights([light]);
    expect(store().selectedLightId).toBe(light.id);
    store().updateLight(light.id, { lumens: 1200 } as Partial<SceneLight>);
    expect(store().lighting.lights[0]).toMatchObject({ lumens: 1200, position: [1, 2.68, 1] });
    store().removeLight(light.id);
    expect(store().lighting.lights).toEqual([]);
    expect(store().selectedLightId).toBeNull();
    store().undo();
    expect(store().lighting.lights).toHaveLength(1);
  });

  it('selecting a part deselects the light and the other way round', () => {
    const light = makeCeilingLight([1, 2.68, 1]);
    store().addLights([light]);
    store().select(['door']);
    expect(store().selectedLightId).toBeNull();
    store().selectLight(light.id);
    expect(store().selected).toEqual([]);
  });

  it('loads saved lighting with a version', () => {
    const saved = { ...DEFAULT_LIGHTING, exposure: 1.7 };
    store().load('import-2', {}, saved);
    expect(store().lighting.exposure).toBe(1.7);
  });
});

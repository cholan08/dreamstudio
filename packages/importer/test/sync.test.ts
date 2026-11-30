import { Document, NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIGHTING, type SceneData } from '@dreamstudio/shared';
import {
  carryOverScene,
  matchParts,
  readPartIndex,
  type PartIndex,
  type PartRecord,
} from '../src/sync.js';

const part = (
  key: string,
  category: string,
  min: [number, number, number],
  max: [number, number, number],
  materialName: string | null = 'Oak',
): PartRecord => ({ key, category, min, max, materialName });

describe('matchParts', () => {
  it('matches by the same ID first, if the size is the same', () => {
    const result = matchParts(
      [part('A', 'DOOR', [0, 0, 0], [0.6, 0.7, 0.02])],
      [part('A', 'DOOR', [1, 0, 0], [1.6, 0.7, 0.02])],
    );
    expect(result.pairs.get('A')).toBe('A');
    expect(result.sameId).toBe(1);
  });

  it('matches by type, place and size when the IDs changed', () => {
    const result = matchParts(
      [
        part('old-1', 'DOOR', [0, 0, 0], [0.6, 0.7, 0.02]),
        part('old-2', 'DOOR', [0.6, 0, 0], [1.2, 0.7, 0.02]),
      ],
      [
        part('new-2', 'DOOR', [0.6001, 0, 0], [1.2, 0.7, 0.02]),
        part('new-1', 'DOOR', [0, 0, 0], [0.6, 0.7, 0.02]),
      ],
    );
    expect(result.pairs.get('new-1')).toBe('old-1');
    expect(result.pairs.get('new-2')).toBe('old-2');
    expect(result.samePlace).toBe(2);
  });

  it('does not match a different type at the same place, or a different size', () => {
    const result = matchParts(
      [
        part('a', 'DOOR', [0, 0, 0], [0.6, 0.7, 0.02]),
        part('b', 'SHELF', [2, 0, 0], [2.5, 0.02, 0.5]),
      ],
      [
        part('x', 'DRAWER', [0, 0, 0], [0.6, 0.7, 0.02]),
        part('y', 'SHELF', [2, 0, 0], [2.6, 0.02, 0.5]),
      ],
    );
    expect(result.pairs.size).toBe(0);
  });

  it('follows a moved part when only one old part has its type, size and material', () => {
    const result = matchParts(
      [part('a', 'CT', [0, 0.9, 0], [2.4, 0.93, 0.6], 'Stone')],
      [part('b', 'CT', [1, 0.9, 0], [3.4, 0.93, 0.6], 'Stone')],
    );
    expect(result.pairs.get('b')).toBe('a');
    expect(result.moved).toBe(1);
  });

  it('leaves moved parts unmatched when it cannot tell which is which', () => {
    const result = matchParts(
      [
        part('a', 'DOOR', [0, 0, 0], [0.6, 0.7, 0.02]),
        part('b', 'DOOR', [1, 0, 0], [1.6, 0.7, 0.02]),
      ],
      [part('c', 'DOOR', [5, 0, 0], [5.6, 0.7, 0.02])],
    );
    expect(result.pairs.size).toBe(0);
  });
});

describe('carryOverScene', () => {
  const oldIndex: PartIndex = {
    parts: [
      part('door-old', 'DOOR', [0, 0, 0], [0.6, 0.7, 0.02]),
      part('top-old', 'CT', [0, 0.9, 0], [2.4, 0.93, 0.6], 'Granite'),
      part('gone', 'SHELF', [3, 0, 0], [3.5, 0.02, 0.5]),
    ],
    materialNames: { 'CVMaterial-1': 'Oak', 'CVMaterial-2': 'Granite' },
  };
  const newIndex: PartIndex = {
    parts: [
      part('door-new', 'DOOR', [0, 0, 0], [0.6, 0.7, 0.02]),
      part('top-new', 'CT', [0, 0.9, 0], [2.4, 0.93, 0.6], 'Granite'),
      part('extra', 'DOOR', [4, 0, 0], [4.4, 0.7, 0.02]),
    ],
    // Numbered differently in the new export.
    materialNames: { 'CVMaterial-7': 'Granite', 'CVMaterial-8': 'Oak' },
  };
  const oldData: SceneData = {
    schemaVersion: 1,
    materials: {
      'door-old': { type: 'color', color: '#9aa894', finish: 'matte' },
      'top-old': { type: 'source', materialId: 'CVMaterial-1' },
      gone: { type: 'library', materialId: '11111111-1111-4111-8111-111111111111' },
    },
    lighting: { ...DEFAULT_LIGHTING, exposure: 1.4 },
    furniture: [
      {
        id: 'f1',
        modelId: '33333333-3333-4333-8333-333333333333',
        position: [1, 0, 1],
        rotationYDeg: 90,
      },
    ],
    views: [
      {
        id: 'v1',
        name: 'Island',
        mode: 'orbit',
        position: [5, 4, 5],
        target: [0, 1, 0],
        fovDeg: 50,
      },
    ],
  };

  it('moves material choices onto the matched new parts', () => {
    const result = carryOverScene(oldData, oldIndex, newIndex);
    expect(result.data.materials['door-new']).toEqual({
      type: 'color',
      color: '#9aa894',
      finish: 'matte',
    });
    // File material found again by name under its new ID.
    expect(result.data.materials['top-new']).toEqual({
      type: 'source',
      materialId: 'CVMaterial-8',
    });
    expect(result.materials).toEqual({ carried: 2, dropped: 1 });
    expect(result.parts).toMatchObject({ total: 3, added: 1, removed: 1 });
  });

  it('copies lighting, furniture and views', () => {
    const result = carryOverScene(oldData, oldIndex, newIndex);
    expect(result.data.lighting?.exposure).toBe(1.4);
    expect(result.data.furniture).toEqual(oldData.furniture);
    expect(result.data.views).toEqual(oldData.views);
    expect(result).toMatchObject({ furniture: 1, lights: 0, views: 1 });
  });
});

describe('readPartIndex', () => {
  it('reads part boxes and material names from a GLB', async () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const material = doc.createMaterial('Oak').setExtras({ cvMaterialId: 'CVMaterial-1' });
    const box = new Float32Array([0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 2, 3]);
    const mesh = doc
      .createMesh('m')
      .addPrimitive(
        doc
          .createPrimitive()
          .setAttribute(
            'POSITION',
            doc.createAccessor().setType('VEC3').setArray(box).setBuffer(buffer),
          )
          .setMaterial(material),
      );
    const node = doc
      .createNode('N_DOOR-Sh1_Door')
      .setMesh(mesh)
      .setTranslation([5, 0, 0])
      .setExtras({ kind: 'part', cvNodeId: 'N_DOOR-Sh1_Door', category: 'DOOR' });
    doc.createScene().addChild(node);
    const glb = await new NodeIO().writeBinary(doc);

    const index = await readPartIndex(glb);
    expect(index.materialNames).toEqual({ 'CVMaterial-1': 'Oak' });
    expect(index.parts).toEqual([
      {
        key: 'N_DOOR-Sh1_Door',
        category: 'DOOR',
        min: [5, 0, 0],
        max: [6, 2, 3],
        materialName: 'Oak',
      },
    ]);
  });
});

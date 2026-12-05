import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type BufferAttribute } from 'three';
import type { ImportedPartInfo, LibraryMaterial } from '@dreamstudio/shared';
import {
  addWorldUvs,
  applyMaterials,
  buildPartIndex,
  isVisibleInScene,
  partKeyOf,
  roomInterior,
} from './sceneModel';
import type { PartInfo } from './editorStore';

const OAK = '11111111-1111-4111-8111-111111111111';
/** A library material without texture images (so no image loading is needed in tests). */
const oak: LibraryMaterial = {
  id: OAK,
  name: 'Light oak',
  category: 'WOOD',
  code: null,
  brand: null,
  color: '#c8a77a',
  roughness: 0.55,
  metalness: 0,
  widthMm: 2400,
  heightMm: 1200,
  maps: { color: false, normal: false, roughness: false },
  source: 'Test',
  license: 'CC0',
  archived: false,
  updatedAt: '2026-11-30T00:00:00.000Z',
};

/** A tiny scene shaped like an imported GLB: an assembly with two parts and a hidden drill hole. */
function makeScene() {
  const wood = new MeshStandardMaterial({ name: 'Wood' });
  wood.userData = { cvMaterialId: 'M-wood' };
  const stone = new MeshStandardMaterial({ name: 'Stone' });
  stone.userData = { cvMaterialId: 'M-stone' };

  const part = (key: string, category: string, material: MeshStandardMaterial, hidden = false) => {
    const mesh = new Mesh(new BoxGeometry(0.6, 0.72, 0.018), material);
    const info: ImportedPartInfo = {
      kind: 'part',
      partId: key,
      category,
      cvNodeId: key,
      hiddenByDefault: hidden,
      assemblyId: 'cab',
    };
    mesh.userData = info;
    return mesh;
  };

  const root = new Group();
  const cabinet = new Group();
  cabinet.userData = { kind: 'assembly', cvNodeId: 'cab' };
  const door = part('door', 'S_DSLAB', wood);
  const top = part('top', 'CT', stone);
  top.position.set(5, 0, 0); // far away: must be inside the bounds
  const hole = part('hole', 'HOLE', wood, true);
  hole.position.set(50, 0, 0); // hidden detail: must NOT stretch the bounds
  cabinet.add(door, top, hole);
  root.add(cabinet);
  return { root, door, top, hole, wood, stone };
}

describe('buildPartIndex', () => {
  it('finds parts, their source materials, sizes and bounds', () => {
    const { root } = makeScene();
    const index = buildPartIndex(root);
    expect([...index.parts.keys()].sort()).toEqual(['door', 'hole', 'top']);
    expect([...index.sourceMaterials.keys()].sort()).toEqual(['M-stone', 'M-wood']);
    expect(index.parts.get('door')?.info).toMatchObject({
      category: 'S_DSLAB',
      sourceMaterialId: 'M-wood',
      sizeMm: [600, 720, 18],
    });
    expect(index.bounds.max.x).toBeCloseTo(5.3);
  });
});

describe('applyMaterials', () => {
  it('shows chosen materials, highlights selection, and resets', () => {
    const { root, door, top, wood, stone } = makeScene();
    const index = buildPartIndex(root);

    applyMaterials(index, { door: { type: 'source', materialId: 'M-stone' } }, new Set());
    expect(door.material).toBe(stone);

    applyMaterials(
      index,
      { door: { type: 'color', color: '#9aa894', finish: 'matte' } },
      new Set(['top']),
    );
    const colored = door.material as MeshStandardMaterial;
    expect(colored.color.getHexString()).toBe('9aa894');
    expect(colored.roughness).toBeCloseTo(0.85);
    const selectedTop = top.material as MeshStandardMaterial;
    expect(selectedTop).not.toBe(stone); // a highlighted copy…
    expect(selectedTop.emissiveIntensity).toBeGreaterThan(0); // …tinted blue
    expect(stone.emissiveIntensity).toBe(1); // the shared original is untouched (three.js default)
    expect(stone.emissive.getHex()).toBe(0);

    applyMaterials(index, {}, new Set());
    expect(door.material).toBe(wood);
    expect(top.material).toBe(stone);
  });

  it('remembers the original even when the cached scene is indexed again', () => {
    const { root, door, wood } = makeScene();
    applyMaterials(
      buildPartIndex(root),
      { door: { type: 'color', color: '#000000', finish: 'gloss' } },
      new Set(),
    );
    const again = buildPartIndex(root); // e.g. reopening the project
    applyMaterials(again, {}, new Set());
    expect(door.material).toBe(wood);
  });
});

describe('picking helpers', () => {
  it('finds the part of a hit object and respects hidden parents', () => {
    const { root, door, hole } = makeScene();
    expect(partKeyOf(door)).toBe('door');
    expect(partKeyOf(root)).toBeNull();
    hole.visible = false;
    expect(isVisibleInScene(hole)).toBe(false);
    expect(isVisibleInScene(door)).toBe(true);
    door.parent!.visible = false;
    expect(isVisibleInScene(door)).toBe(false);
  });
});

describe('library materials and remembered choices', () => {
  it('shows a chosen library material, and a remembered one on parts without a choice', () => {
    const { root, door, top, stone } = makeScene();
    const index = buildPartIndex(root);
    expect(index.parts.get('door')?.info.sourceMaterialName).toBe('Wood');

    applyMaterials(index, { top: { type: 'library', materialId: OAK } }, new Set(), {
      library: { [OAK]: oak },
      aliases: {},
    });
    expect((top.material as MeshStandardMaterial).name).toBe('Light oak');

    // "Wood" (the door's Cabinet Vision material) is remembered as oak
    applyMaterials(index, {}, new Set(), { library: { [OAK]: oak }, aliases: { wood: OAK } });
    expect((door.material as MeshStandardMaterial).name).toBe('Light oak');
    expect(top.material).toBe(stone);

    // an explicit choice wins over the remembered one
    applyMaterials(index, { door: { type: 'source', materialId: 'M-stone' } }, new Set(), {
      library: { [OAK]: oak },
      aliases: { wood: OAK },
    });
    expect(door.material).toBe(stone);
  });

  it('falls back to the original when a library material is unknown', () => {
    const { root, door, wood } = makeScene();
    applyMaterials(buildPartIndex(root), { door: { type: 'library', materialId: OAK } }, new Set());
    expect(door.material).toBe(wood);
  });
});

describe('addWorldUvs', () => {
  it('adds texture coordinates in metres, with "up" as texture up on upright faces', () => {
    const mesh = new Mesh(new BoxGeometry(2, 1, 0.5), new MeshStandardMaterial());
    mesh.position.set(10, 0, 0);
    mesh.updateMatrixWorld(true);
    addWorldUvs(mesh);
    const uv = mesh.geometry.getAttribute('uv1') as BufferAttribute;
    const normal = mesh.geometry.getAttribute('normal') as BufferAttribute;
    const position = mesh.geometry.getAttribute('position') as BufferAttribute;
    expect(uv.count).toBe(position.count);
    for (let i = 0; i < position.count; i++) {
      const facesZ = Math.abs(normal.getZ(i)) > 0.9;
      if (facesZ) {
        // front / back face: u = world x (box moved to x = 10), v = world y
        expect(uv.getX(i)).toBeCloseTo(position.getX(i) + 10);
        expect(uv.getY(i)).toBeCloseTo(position.getY(i));
      }
    }
    // running it again keeps the existing coordinates
    addWorldUvs(mesh);
    expect(mesh.geometry.getAttribute('uv1')).toBe(uv);
  });
});

describe('roomInterior', () => {
  const wall = (min: [number, number, number], max: [number, number, number]): PartInfo => ({
    key: `wall-${min.join()}`,
    name: 'wall',
    category: 'WALL',
    partId: null,
    hiddenByDefault: false,
    sourceMaterialId: null,
    sourceMaterialName: null,
    sizeMm: [0, 0, 0],
    boundsMin: min,
    boundsMax: max,
  });

  it('finds the inside between 150 mm walls (the sample kitchen)', () => {
    const walls = [
      wall([-3.412, 0, -1.889], [-3.262, 2.7, 2.911]),
      wall([-3.412, 0, -1.889], [1.888, 2.7, -1.739]),
      wall([1.738, 0, -1.889], [1.888, 2.7, 2.911]),
      wall([-3.412, 0, 2.761], [1.888, 2.7, 2.911]),
    ];
    const { min, max } = roomInterior(walls, [-3.514, 0, -1.991], [1.99, 2.713, 3.013]);
    expect(min[0]).toBeCloseTo(-3.262);
    expect(max[0]).toBeCloseTo(1.738);
    expect(min[2]).toBeCloseTo(-1.739);
    expect(max[2]).toBeCloseTo(2.761);
  });

  it('keeps the whole room without walls', () => {
    expect(roomInterior([], [0, 0, 0], [4, 3, 5])).toEqual({ min: [0, 0, 0], max: [4, 3, 5] });
  });
});

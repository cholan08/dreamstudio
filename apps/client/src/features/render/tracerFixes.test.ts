import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Texture, type BufferGeometry } from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';
import { AtlasTexture } from 'three-gpu-pathtracer/src/webgpu/AtlasTexture.js';
// The path tracer's own source, to check that what we work around is still there.
import atlasSource from '../../../node_modules/three-gpu-pathtracer/src/webgpu/AtlasTexture.js?raw';
import tracerSource from '../../../node_modules/three-gpu-pathtracer/src/webgpu/WebGPUPathTracer.js?raw';
import computeDataSource from '../../../node_modules/three-gpu-pathtracer/src/webgpu/nodes/PathtracerBVHComputeData.js?raw';
import { describe, expect, it } from 'vitest';
import {
  giveOwnIndexes,
  installAtlasUvFix,
  installTextureSlotPadding,
  TEXTURE_SLOTS,
  withUvSet0,
} from './tracerFixes';

const texture = (channel: number) => {
  const result = new Texture();
  result.channel = channel;
  return result;
};

describe('texture atlas copy (UV set 1 textures)', () => {
  it('still copies each texture with its own UV set, and reads the UV set when shading (fails when an update changes this)', () => {
    expect(atlasSource).toContain('_renderTextures( renderer, textures, placements ) {');
    expect(atlasSource).toContain('this._renderTextures( renderer, textures, placements );');
    expect(atlasSource).toContain('quadMesh.material.map = clone;');
    expect(atlasSource).toContain('quadMesh.material.map = texture;');
    expect(computeDataSource).toContain('const channel = texture.channel & 7;');
  });

  it('withUvSet0 copies with UV set 0 and puts every UV set back, also after an error', () => {
    const textures = [texture(1), texture(0), texture(2)];
    expect(withUvSet0(textures, () => textures.map((t) => t.channel))).toEqual([0, 0, 0]);
    expect(textures.map((t) => t.channel)).toEqual([1, 0, 2]);
    expect(() =>
      withUvSet0(textures, () => {
        throw new Error('copy failed');
      }),
    ).toThrow('copy failed');
    expect(textures.map((t) => t.channel)).toEqual([1, 0, 2]);
  });

  it('still sizes the programs by the number of textures (fails when an update changes this)', () => {
    expect(atlasSource).toContain('_buildTextureInfo( placements ) {');
    expect(atlasSource).toContain('const info = this.textureInfo;');
    expect(atlasSource).toContain('this._buildTextureInfo( placements );');
    expect(computeDataSource).toContain("uniformArray( textureAtlas.textureInfo, 'uvec4' )");
  });

  it('pads the per-texture list to a fixed length, once, and keeps longer lists', () => {
    const original = AtlasTexture.prototype._buildTextureInfo;
    try {
      installTextureSlotPadding();
      installTextureSlotPadding();
      const atlas = Object.create(AtlasTexture.prototype) as AtlasTexture;
      atlas.textureInfo = [];
      const place = (i: number) => ({ x: i, y: 2 * i, w: 16, h: 8, page: 1 });
      atlas._buildTextureInfo([place(1), place(2), place(3)]);
      expect(atlas.textureInfo).toHaveLength(TEXTURE_SLOTS);
      expect(atlas.textureInfo[1]!.toArray()).toEqual([2 | (4 << 16), 16 | (8 << 16), 1, 0]);
      expect(atlas.textureInfo[3]!.toArray()).toEqual([0, 0, 0, 0]);
      atlas._buildTextureInfo(Array.from({ length: TEXTURE_SLOTS + 5 }, (_, i) => place(i)));
      expect(atlas.textureInfo).toHaveLength(TEXTURE_SLOTS + 5);
    } finally {
      AtlasTexture.prototype._buildTextureInfo = original;
    }
  });

  it("wraps the atlas's copy once", () => {
    const original = AtlasTexture.prototype._renderTextures;
    const seen: number[][] = [];
    AtlasTexture.prototype._renderTextures = (_renderer, textures) => {
      seen.push(textures.map((t) => t.channel));
    };
    try {
      installAtlasUvFix();
      installAtlasUvFix();
      const textures = [texture(1), texture(0)];
      AtlasTexture.prototype._renderTextures.call(
        Object.create(AtlasTexture.prototype),
        null,
        textures,
        [],
      );
      expect(seen).toEqual([[0, 0]]);
      expect(textures.map((t) => t.channel)).toEqual([1, 0]);
    } finally {
      AtlasTexture.prototype._renderTextures = original;
    }
  });
});

describe('giveOwnIndexes (parts that share one index)', () => {
  const BVH_OPTIONS = { strategy: SAH, targetLeafSize: 5 }; // the tracer's

  it("still reuses a geometry's search tree, built with the index sorted in place (fails when an update changes this)", () => {
    expect(tracerSource).toContain(
      'const MESH_BVH_OPTIONS = { strategy: SAH, targetLeafSize: 5 };',
    );
    expect(tracerSource).toContain('if ( ! child.geometry.boundsTree ) {');
  });

  /** A worktop-like slab and a tall board: same topology, so a glTF file shares their index. */
  function sharedPair(): [BufferGeometry, BufferGeometry] {
    const worktop = new BoxGeometry(2.4, 0.04, 0.6, 3, 2, 2);
    const board = new BoxGeometry(0.02, 2, 0.6, 3, 2, 2);
    board.setIndex(worktop.index);
    return [worktop, board];
  }

  const treeOf = (geometry: BufferGeometry) => (geometry as { boundsTree?: MeshBVH }).boundsTree;

  const build = (geometry: BufferGeometry) => {
    (geometry as { boundsTree?: MeshBVH }).boundsTree ??= new MeshBVH(geometry, BVH_OPTIONS);
  };

  /** Whether every triangle of each leaf lies inside the leaf's box (rays only find it there). */
  function treeMatches(geometry: BufferGeometry): boolean {
    const index = geometry.index!.array;
    const position = geometry.attributes.position!;
    let matches = true;
    treeOf(geometry)!.traverse((_depth, isLeaf, box, offset, count) => {
      if (!isLeaf) return;
      for (let i = offset * 3; i < (offset + count) * 3; i++) {
        const corner = [
          position.getX(index[i]!),
          position.getY(index[i]!),
          position.getZ(index[i]!),
        ];
        corner.forEach((value, axis) => {
          if (value < box[axis]! - 1e-6 || value > box[axis + 3]! + 1e-6) matches = false;
        });
      }
    });
    return matches;
  }

  it('without it, the second tree re-sorts the shared index under the first (why the fix exists)', () => {
    const [worktop, board] = sharedPair();
    build(worktop);
    expect(treeMatches(worktop)).toBe(true);
    build(board);
    expect(treeMatches(worktop)).toBe(false);
  });

  it('gives each geometry its own index, so every tree stays whole', () => {
    const [worktop, board] = sharedPair();
    const material = new MeshBasicMaterial();
    const root = new Group();
    root.add(new Mesh(worktop, material), new Mesh(board, material), new Mesh(worktop, material));
    build(worktop); // a tree built earlier on the shared index
    const before = Array.from(worktop.index!.array);

    giveOwnIndexes(root);
    expect(worktop.index!.array).not.toBe(board.index!.array);
    expect(Array.from(board.index!.array)).toEqual(before);
    expect(treeOf(worktop)).toBeUndefined(); // built on the shared index: dropped

    root.traverse((object) => {
      if ((object as Mesh).isMesh) build((object as Mesh).geometry);
    });
    expect(treeMatches(worktop)).toBe(true);
    expect(treeMatches(board)).toBe(true);
  });

  it('leaves geometries with their own index alone', () => {
    const own = new BoxGeometry(1, 1, 1);
    build(own);
    const tree = treeOf(own);
    const index = own.index;
    const root = new Group();
    root.add(new Mesh(own, new MeshBasicMaterial()), new Mesh(own, new MeshBasicMaterial()));
    giveOwnIndexes(root);
    expect(own.index).toBe(index);
    expect(treeOf(own)).toBe(tree);
  });
});

import { describe, expect, it } from 'vitest';
import { ShaderChunk, ShaderLib } from 'three';
import type { PartInfo } from './editorStore';
import type { Vec3 } from './lighting';
import {
  installRoomLightMask,
  roomLightBoxValue,
  setRoomLightBox,
  wallLightBox,
} from './roomLightMask';

describe('room light mask', () => {
  it("fits into three.js's lighting code (fails when a three.js update moves it)", () => {
    expect(installRoomLightMask()).toBe(true);
    const lights = ShaderChunk.lights_fragment_begin;
    expect(lights.match(/directLight\.color \*= roomLightMask;/g)).toHaveLength(2); // point, spot
    expect(lights).toContain('rectAreaLight.color *= roomLightMask;');
    expect(lights.match(/float roomLightMask/g)).toHaveLength(1);
    expect(ShaderChunk.lights_pars_begin.startsWith('uniform vec4 roomLightBox;')).toBe(true);
  });

  it('is installed once, with one value shared by all lit materials', () => {
    installRoomLightMask();
    expect(ShaderChunk.lights_fragment_begin.match(/float roomLightMask/g)).toHaveLength(1);
    expect(ShaderLib.physical.uniforms.roomLightBox?.value).toBe(roomLightBoxValue());
    expect(ShaderLib.lambert.uniforms.roomLightBox?.value).toBe(roomLightBoxValue());
    expect(ShaderLib.basic.uniforms.roomLightBox).toBeUndefined(); // unlit
  });

  it('sets the box a little wider than the walls, and clears it', () => {
    setRoomLightBox({ minX: -1, minZ: -2, maxX: 3, maxZ: 4 });
    expect(roomLightBoxValue()).toEqual({ x: -1.02, y: -2.02, z: 3.02, w: 4.02 });
    setRoomLightBox(null);
    expect(roomLightBoxValue()).toEqual({ x: 0, y: 0, z: 0, w: 0 }); // no limit
  });
});

describe('wallLightBox', () => {
  const wall = (key: string, min: Vec3, max: Vec3, hidden = false): PartInfo => ({
    key,
    name: key,
    category: 'WALL',
    partId: null,
    hiddenByDefault: hidden,
    sourceMaterialId: null,
    sourceMaterialName: null,
    sizeMm: [(max[0] - min[0]) * 1000, (max[1] - min[1]) * 1000, (max[2] - min[2]) * 1000],
    boundsMin: min,
    boundsMax: max,
  });
  const left = wall('left', [-3.41, 0, -1.89], [-3.26, 2.7, 2.91]);
  const back = wall('back', [-3.41, 0, -1.89], [1.89, 2.7, -1.74]);
  const right = wall('right', [1.74, 0, -1.89], [1.89, 2.7, 2.91]);
  const front = wall('front', [-3.41, 0, 2.76], [1.89, 2.7, 2.91]);

  it("is the walls' outer faces for a closed room", () => {
    expect(wallLightBox([left, back, right, front])).toEqual({
      minX: -3.41,
      maxX: 1.89,
      minZ: -1.89,
      maxZ: 2.91,
    });
  });

  it('leaves sides without walls open (open plan)', () => {
    expect(wallLightBox([left, back])).toEqual({
      minX: -3.41,
      maxX: 1e6,
      minZ: -1.89,
      maxZ: 1e6,
    });
    // A short wall stub does not close a side.
    const stub = wall('stub', [1.74, 0, -1.89], [1.89, 2.7, -0.89]);
    expect(wallLightBox([left, back, stub, front])?.maxX).toBe(1e6);
  });

  it('ignores hidden walls, and gives no box without walls', () => {
    expect(wallLightBox([])).toBeNull();
    expect(wallLightBox([wall('hidden', [0, 0, 0], [0.1, 2.7, 3], true)])).toBeNull();
  });
});

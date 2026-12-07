import { ShaderChunk, ShaderLib } from 'three';
import type { PartInfo } from './editorStore';

/**
 * Lights of the live view (downlights, pendants, LED strips…) cast no shadows — only the sun
 * does — so they would also shine through the walls onto what lies outside, e.g. the floor slab
 * that sticks out beyond the walls. This limits them to the floor plan inside the walls' outer
 * faces. Photoreal images trace real shadows and do not need it.
 *
 * It works by a small addition to three.js's shared lighting shader code, installed once when
 * this module loads (before anything is drawn). The sun, the sky and glowing materials are not
 * affected.
 */

/** Floor-plan box where local lights shine (on x / z); open sides are far away. */
export interface LightBox {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

interface BoxValue {
  x: number;
  y: number;
  z: number;
  w: number;
}

/**
 * One value shared by every lit material (x = min x, y = min z, z = max x, w = max z).
 * A plain object, not a Vector4, so three.js keeps this one object instead of a copy per
 * material. max x ≤ min x means "no limit" — also what a shader without the value reads (0).
 * After a hot reload in development the value already installed is reused.
 */
const ROOM_LIGHT_BOX: BoxValue = (ShaderLib.physical.uniforms.roomLightBox?.value as
  BoxValue | undefined) ?? { x: 0, y: 0, z: 0, w: 0 };

const MASK_GLSL = /* glsl */ `
float roomLightMask = 1.0;
if ( roomLightBox.z > roomLightBox.x ) {
	vec2 roomLightXZ = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xz;
	roomLightMask = ( all( greaterThanEqual( roomLightXZ, roomLightBox.xy ) ) && all( lessThanEqual( roomLightXZ, roomLightBox.zw ) ) ) ? 1.0 : 0.0;
}
`;

const DIMMED = '\n\t\tdirectLight.color *= roomLightMask;';

/** Where the mask goes in three.js's shader code (`after` = '' puts it at the start). */
const PATCHES: {
  chunk: 'lights_pars_begin' | 'lights_fragment_begin';
  after: string;
  add: string;
}[] = [
  { chunk: 'lights_pars_begin', after: '', add: 'uniform vec4 roomLightBox;\n' },
  {
    chunk: 'lights_fragment_begin',
    after: 'vec3 geometryPosition = - vViewPosition;',
    add: MASK_GLSL,
  },
  {
    chunk: 'lights_fragment_begin',
    after: 'getPointLightInfo( pointLight, geometryPosition, directLight );',
    add: DIMMED,
  },
  {
    chunk: 'lights_fragment_begin',
    after: 'getSpotLightInfo( spotLight, geometryPosition, directLight );',
    add: DIMMED,
  },
  {
    chunk: 'lights_fragment_begin',
    after: 'rectAreaLight = rectAreaLights[ i ];',
    add: '\n\t\trectAreaLight.color *= roomLightMask;',
  },
];

let installed: boolean | null = null;

/**
 * Adds the mask to three.js's lighting code. Changes nothing (and returns false) unless every
 * addition finds its place — a three.js update would then just bring the old behaviour back.
 */
export function installRoomLightMask(): boolean {
  if (installed !== null) return installed;
  const chunks = ShaderChunk as unknown as Record<string, string>;
  if (!chunks.lights_pars_begin?.includes('roomLightBox')) {
    const next: Record<string, string> = {};
    for (const patch of PATCHES) {
      const source = next[patch.chunk] ?? chunks[patch.chunk] ?? '';
      if (patch.after === '') {
        next[patch.chunk] = patch.add + source;
      } else if (source.includes(patch.after)) {
        next[patch.chunk] = source.replace(patch.after, () => patch.after + patch.add);
      } else {
        console.warn('Room light mask not installed: three.js lighting code has changed.');
        installed = false;
        return false;
      }
    }
    Object.assign(chunks, next);
  }
  // Every built-in lit material (standard, physical, lambert, phong, toon…) reads the value.
  for (const shader of Object.values(ShaderLib)) {
    if ('ambientLightColor' in shader.uniforms) {
      shader.uniforms.roomLightBox = { value: ROOM_LIGHT_BOX };
    }
  }
  installed = true;
  return true;
}

installRoomLightMask();

/** Limits local lights to `box` (plus 2 cm), or lets them shine everywhere (null). */
export function setRoomLightBox(box: LightBox | null): void {
  const margin = 0.02;
  Object.assign(
    ROOM_LIGHT_BOX,
    box
      ? { x: box.minX - margin, y: box.minZ - margin, z: box.maxX + margin, w: box.maxZ + margin }
      : { x: 0, y: 0, z: 0, w: 0 },
  );
}

/** The value the shaders read now (for tests). */
export const roomLightBoxValue = (): Readonly<BoxValue> => ROOM_LIGHT_BOX;

const OPEN = 1e6;

/**
 * Where local lights may shine on the floor plan: inside the outer faces of the room's walls.
 * A side counts as closed only when walls run along it for at least half its length, so open
 * plans (a missing wall) are not cut off. Null when the design has no walls.
 */
export function wallLightBox(parts: PartInfo[]): LightBox | null {
  const walls = parts.filter(
    (part) => part.category === 'WALL' && !part.hiddenByDefault && part.sizeMm.some((v) => v > 0),
  );
  if (walls.length === 0) return null;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const wall of walls) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, wall.boundsMin[i]!);
      max[i] = Math.max(max[i]!, wall.boundsMax[i]!);
    }
  }
  /** Do walls run along the side at `at` (their outer face on `side` of axis `axis`)? */
  const closed = (axis: 0 | 2, at: number, side: 'min' | 'max') => {
    const along = axis === 0 ? 2 : 0;
    let length = 0;
    for (const wall of walls) {
      const face = side === 'min' ? wall.boundsMin[axis] : wall.boundsMax[axis];
      const thickness = wall.boundsMax[axis] - wall.boundsMin[axis];
      const wallLength = wall.boundsMax[along] - wall.boundsMin[along];
      if (Math.abs(face - at) <= 0.02 && thickness < wallLength) length += wallLength;
    }
    return length >= (max[along]! - min[along]!) * 0.5;
  };
  return {
    minX: closed(0, min[0]!, 'min') ? min[0]! : -OPEN,
    maxX: closed(0, max[0]!, 'max') ? max[0]! : OPEN,
    minZ: closed(2, min[2]!, 'min') ? min[2]! : -OPEN,
    maxZ: closed(2, max[2]!, 'max') ? max[2]! : OPEN,
  };
}

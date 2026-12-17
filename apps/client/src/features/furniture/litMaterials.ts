import {
  Material,
  MeshStandardMaterial,
  TangentSpaceNormalMap,
  type Color,
  type MeshPhongMaterial,
  type Texture,
} from 'three';

/**
 * Furniture materials that react to the room's light like ours do (physically based, "PBR").
 *
 * Old-style materials — COLLADA (3D Warehouse), FBX and OBJ files — were saved fully matte, and
 * "unlit" parts as flat stickers that ignore the lights (also in Night mood). Here every part gets
 * a modern material: the shine the file gives is kept, plain parts get a soft natural sheen.
 * Modern materials (glTF / GLB) are kept as they are.
 */

/** Plain parts (no shine in the file): a soft natural sheen, between our Satin and Matte. */
export const PLAIN_ROUGHNESS = 0.7;
/** Untextured see-through parts of furniture are glass or clear plastic: smooth. */
export const GLASS_ROUGHNESS = 0.08;
/** Texture sharpness at slanted views (as library materials and room additions). */
export const FURNITURE_ANISOTROPY = 8;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Roughness for an old-style shiny (Phong) material. Its highlight size (`shininess`, a Phong
 * exponent n) becomes roughness √(√(2 / (n + 2))) — the usual match of Phong highlights to the
 * microfacet model three.js uses — as far as the file gives a clear highlight (`specular`, linear
 * colour). A faint highlight (three.js's default is almost black) means a plain surface.
 */
export function phongRoughness(shininess: number, specular: Color): number {
  const fromShininess = (2 / (Math.max(0, shininess) + 2)) ** 0.25;
  const strength = smoothstep(0.01, 0.2, Math.max(specular.r, specular.g, specular.b));
  return clamp(PLAIN_ROUGHNESS + (fromShininess - PLAIN_ROUGHNESS) * strength, 0.05, 1);
}

/** Old-style material types the loaders make (COLLADA, FBX, OBJ; glTF "unlit"). */
const OLD_STYLE = [
  'isMeshPhongMaterial',
  'isMeshLambertMaterial',
  'isMeshBasicMaterial',
  'isMeshToonMaterial',
] as const;

/** What an old-style material may carry (each type has a part of it). */
type OldStyle = Material &
  Partial<
    Pick<
      MeshPhongMaterial,
      | 'color'
      | 'map'
      | 'alphaMap'
      | 'aoMap'
      | 'aoMapIntensity'
      | 'normalMap'
      | 'normalMapType'
      | 'normalScale'
      | 'bumpMap'
      | 'bumpScale'
      | 'emissive'
      | 'emissiveMap'
      | 'emissiveIntensity'
      | 'flatShading'
      | 'shininess'
      | 'specular'
      | 'isMeshPhongMaterial'
    >
  >;

/**
 * The material as a modern, lit one (a new material; the textures are shared). Modern materials,
 * and anything that is not a surface (lines, points), come back unchanged.
 */
export function toLitMaterial(source: Material): Material {
  const flags = source as unknown as Record<string, boolean | undefined>;
  if (!OLD_STYLE.some((flag) => flags[flag])) return source;
  const old = source as OldStyle;
  const lit = new MeshStandardMaterial();
  // Name, sides, transparency, vertex colours, alpha test, user data…
  Material.prototype.copy.call(lit, source);
  if (old.color) lit.color.copy(old.color);
  lit.map = old.map ?? null;
  lit.alphaMap = old.alphaMap ?? null;
  lit.aoMap = old.aoMap ?? null;
  lit.aoMapIntensity = old.aoMapIntensity ?? 1;
  lit.normalMap = old.normalMap ?? null;
  lit.normalMapType = old.normalMapType ?? TangentSpaceNormalMap;
  if (old.normalScale) lit.normalScale.copy(old.normalScale);
  lit.bumpMap = old.bumpMap ?? null;
  lit.bumpScale = old.bumpScale ?? 1;
  if (old.emissive) lit.emissive.copy(old.emissive);
  lit.emissiveMap = old.emissiveMap ?? null;
  lit.emissiveIntensity = old.emissiveIntensity ?? 1;
  lit.flatShading = old.flatShading ?? false;
  lit.metalness = 0;
  lit.roughness =
    old.isMeshPhongMaterial && old.specular
      ? phongRoughness(old.shininess ?? 30, old.specular)
      : PLAIN_ROUGHNESS;
  if (lit.transparent && lit.opacity < 0.95 && !lit.map) lit.roughness = GLASS_ROUGHNESS;
  return lit;
}

const litCache = new WeakMap<Material, Material>();

/**
 * `toLitMaterial`, made once per material: copies of a model share their materials (and the
 * look per material slot keeps working).
 */
export function litVersion(material: Material): Material {
  let lit = litCache.get(material);
  if (!lit) {
    lit = toLitMaterial(material);
    litCache.set(material, lit);
  }
  return lit;
}

/** Sharper textures at slanted views. Changes the material's textures (shared by all copies). */
export function sharpenTextures(material: Material): void {
  const maps = material as unknown as Record<string, Texture | null | undefined>;
  for (const key of [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'aoMap',
    'emissiveMap',
    'bumpMap',
  ]) {
    const texture = maps[key];
    if (texture?.isTexture && texture.anisotropy < FURNITURE_ANISOTROPY) {
      texture.anisotropy = FURNITURE_ANISOTROPY;
      texture.needsUpdate = true;
    }
  }
}

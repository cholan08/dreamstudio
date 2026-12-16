import { Vector4, type BufferGeometry, type Mesh, type Object3D, type Texture } from 'three';
// The tracer's texture atlas, imported by path (the package's `src/*` export).
import { AtlasTexture } from 'three-gpu-pathtracer/src/webgpu/AtlasTexture.js';

/*
 * Fixes for three-gpu-pathtracer 0.0.28 (pinned), so photoreal images show the room exactly as the
 * live view does. `tracerFixes.test.ts` fails if an update changes what these rely on.
 */

/** Runs `copy` with every texture set to UV set 0, then puts each texture's own UV set back. */
export function withUvSet0<T>(textures: readonly Texture[], copy: () => T): T {
  const channels = textures.map((texture) => texture.channel);
  for (const texture of textures) texture.channel = 0;
  try {
    return copy();
  } finally {
    textures.forEach((texture, i) => {
      texture.channel = channels[i]!;
    });
  }
}

let installed = false;

/**
 * Before tracing, the tracer copies every texture into one atlas by drawing it on a flat quad. That
 * quad only has UV set 0, but the copy read the texture's own UV set. Our library materials use UV
 * set 1 (real size, in metres), so every pixel of the copy read the same point: wood, tiles and
 * stone came out as one flat colour, and their normal / roughness maps were lost. Copying with UV
 * set 0 fixes it; the tracer still reads each texture's own UV set when it shades.
 */
export function installAtlasUvFix(): void {
  if (installed) return;
  installed = true;
  const copyTextures = AtlasTexture.prototype._renderTextures;
  AtlasTexture.prototype._renderTextures = function (renderer, textures, placements) {
    withUvSet0(textures, () => copyTextures.call(this, renderer, textures, placements));
  };
}

/** Texture slots in the tracer's programs: rooms with up to this many textures share one set. */
export const TEXTURE_SLOTS = 256;

/** Pads the atlas's per-texture list to `TEXTURE_SLOTS` entries (the extra ones are never read). */
export function padTextureInfo(info: Vector4[]): void {
  while (info.length < TEXTURE_SLOTS) info.push(new Vector4(0, 0, 0, 0));
}

let paddingInstalled = false;

/**
 * The tracer writes the scene's number of textures into its programs (the length of the
 * `bvh_textureInfo` array), so every room, and every view showing another set of textures, compiled
 * the programs again before its first sample (2–3 s here, longer on slower computers). With the
 * list padded to a fixed length, rooms with up to `TEXTURE_SLOTS` textures share one set of
 * programs, which `PhotorealEngine.warmUp` compiles while the designer chooses settings. Materials
 * only point at real textures, so the padding is never read.
 */
export function installTextureSlotPadding(): void {
  if (paddingInstalled) return;
  paddingInstalled = true;
  const build = AtlasTexture.prototype._buildTextureInfo;
  AtlasTexture.prototype._buildTextureInfo = function (placements) {
    build.call(this, placements);
    padTextureInfo(this.textureInfo);
  };
}

/**
 * The tracer's search trees (three-mesh-bvh) sort a geometry's index in place, and the tree stays on
 * the geometry (`boundsTree`). Our GLB files share one index between parts of the same shape (glTF
 * dedup), so each tree built re-sorted the index under the trees built before it: their triangles
 * no longer matched their boxes, and faces went missing in photoreal images (a worktop's top, a
 * door's front). Gives every geometry its own index, for good (the live view draws the same
 * triangles), and drops trees built on a shared one.
 */
export function giveOwnIndexes(root: Object3D): void {
  const users = new Map<ArrayLike<number>, BufferGeometry[]>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    const index = mesh.isMesh ? mesh.geometry.index : null;
    if (!index) return;
    const geometries = users.get(index.array) ?? [];
    if (!geometries.includes(mesh.geometry)) geometries.push(mesh.geometry);
    users.set(index.array, geometries);
  });
  for (const geometries of users.values()) {
    if (geometries.length < 2) continue;
    geometries.forEach((geometry, i) => {
      delete (geometry as { boundsTree?: unknown }).boundsTree;
      if (i > 0) geometry.setIndex(geometry.index!.clone());
    });
  }
}

// three-gpu-pathtracer ships no types for this file; only what `tracerFixes.ts` uses.
declare module 'three-gpu-pathtracer/src/webgpu/AtlasTexture.js' {
  import type { Texture, Vector4 } from 'three';

  export class AtlasTexture {
    /** Per-texture place in the atlas, one entry per texture (read by the tracer's programs). */
    textureInfo: Vector4[];
    /** Draws each texture into its place in the atlas (internal). */
    _renderTextures(renderer: unknown, textures: Texture[], placements: unknown[]): void;
    /** Fills `textureInfo` from the placements, one entry per texture (internal). */
    _buildTextureInfo(placements: unknown[]): void;
  }
}

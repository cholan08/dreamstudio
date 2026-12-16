// three-gpu-pathtracer ships no types for this file; only what `tracerFixes.ts` uses.
declare module 'three-gpu-pathtracer/src/webgpu/AtlasTexture.js' {
  import type { Texture } from 'three';

  export class AtlasTexture {
    /** Draws each texture into its place in the atlas (internal). */
    _renderTextures(renderer: unknown, textures: Texture[], placements: unknown[]): void;
  }
}

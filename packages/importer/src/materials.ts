import type { ColladaDocument } from './collada/types.js';

/**
 * How a material's texture coordinates are stored by Cabinet Vision:
 * - `repeats`: already in texture repeats (sampler size > 0, e.g. 5.5 m floor ÷ 1.8 m tile = 3.06).
 * - `fit`: normalized to −1…1, one texture image stretched over the face (sampler size 0).
 * Interpretation still to confirm visually — see docs/TECH-STACK.md §6.
 */
export type UvMode = 'repeats' | 'fit';

export interface MaterialInfo {
  id: string;
  /** Readable name: texture file name, or the colour. */
  name: string;
  /** Diffuse colour (sRGB 0–1). White when a texture is used. */
  colorSrgb: [number, number, number];
  /** Colour shown when the texture picture is missing (sRGB 0–1). */
  fallbackSrgb: [number, number, number];
  colorHex: string;
  imageId: string | null;
  /** Texture file reference from the .dae, e.g. `images\wood.jpg`. */
  texturePath: string | null;
  /** Size of one texture repeat in file units (inches for Cabinet Vision). */
  samplerSize: [number, number] | null;
  transparent: boolean;
  uvMode: UvMode;
}

const toHex = (rgb: readonly number[]): string =>
  '#' +
  rgb
    .slice(0, 3)
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, c)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

/** `images\_8355_Sf_Leon_Wood_Light_.jpg` → `8355 Sf Leon Wood Light` */
export function readableTextureName(path: string): string {
  const file = path.replace(/\\/g, '/').split('/').pop() ?? path;
  const cleaned = file
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || file;
}

export function describeMaterials(doc: ColladaDocument): Map<string, MaterialInfo> {
  const result = new Map<string, MaterialInfo>();
  for (const material of doc.materials.values()) {
    const effect = material.effectId ? doc.effects.get(material.effectId) : undefined;
    const texturePath = effect?.diffuseImageId
      ? (doc.images.get(effect.diffuseImageId) ?? null)
      : null;
    const color: [number, number, number] = texturePath
      ? [1, 1, 1]
      : effect?.diffuseColor
        ? [effect.diffuseColor[0], effect.diffuseColor[1], effect.diffuseColor[2]]
        : [0.8, 0.8, 0.8];
    const colorHex = toHex(color);
    // Cabinet Vision often stores a colour near the picture's as emission. White and its
    // default beige (0.9255 0.8902 0.8078) tell nothing, so those stay light grey.
    const emission = effect?.emissionColor;
    const near = (a: number, b: number) => Math.abs(a - b) < 0.003;
    const uninformative =
      !emission ||
      (emission[0] >= 0.99 && emission[1] >= 0.99 && emission[2] >= 0.99) ||
      (near(emission[0], 0.9255) && near(emission[1], 0.8902) && near(emission[2], 0.8078));
    const fallback: [number, number, number] = uninformative
      ? [0.8, 0.8, 0.8]
      : [emission[0], emission[1], emission[2]];
    const samplerSize = effect?.samplerSize ?? null;
    const hasRealSize = samplerSize !== null && (samplerSize[0] > 0 || samplerSize[1] > 0);

    result.set(material.id, {
      id: material.id,
      name:
        material.label ?? (texturePath ? readableTextureName(texturePath) : `Colour ${colorHex}`),
      colorSrgb: color,
      fallbackSrgb: texturePath ? fallback : color,
      colorHex,
      imageId: texturePath ? (effect?.diffuseImageId ?? null) : null,
      texturePath,
      samplerSize,
      transparent: effect?.transparent ?? false,
      uvMode: texturePath && !hasRealSize ? 'fit' : 'repeats',
    });
  }
  return result;
}

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

/** A material of an imported design, with its texture picture (for AI material matching). */
export interface DesignMaterial {
  /** Cabinet Vision material ID of this export. */
  id: string;
  /** Cabinet Vision material name, e.g. "8355 Sf Leon Wood Light" (remembered choices use it). */
  name: string;
  /** Colour as #rrggbb (Cabinet Vision's colour, else the material's base colour). */
  color: string;
  /** The texture picture as stored in the GLB (JPEG / PNG), or null. */
  texture: { bytes: Uint8Array; mimeType: string } | null;
}

const toSrgb = (linear: number) =>
  linear <= 0.0031308 ? linear * 12.92 : 1.055 * Math.pow(linear, 1 / 2.4) - 0.055;
const hex = (value: number) =>
  Math.round(Math.min(1, Math.max(0, value)) * 255)
    .toString(16)
    .padStart(2, '0');

/** Reads the design's materials and their pictures from a GLB written by the importer. */
export async function readDesignMaterials(glb: Uint8Array): Promise<DesignMaterial[]> {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const document = await io.readBinary(glb);

  const materials: DesignMaterial[] = [];
  for (const material of document.getRoot().listMaterials()) {
    const extras = material.getExtras() as { cvMaterialId?: unknown; cvColor?: unknown };
    if (typeof extras.cvMaterialId !== 'string') continue;
    const [r = 0.8, g = 0.8, b = 0.8] = material.getBaseColorFactor();
    const color =
      typeof extras.cvColor === 'string' && /^#[0-9a-f]{6}$/i.test(extras.cvColor)
        ? extras.cvColor.toLowerCase()
        : `#${hex(toSrgb(r))}${hex(toSrgb(g))}${hex(toSrgb(b))}`;
    const texture = material.getBaseColorTexture();
    const bytes = texture?.getImage();
    materials.push({
      id: extras.cvMaterialId,
      name: material.getName(),
      color,
      texture:
        texture && bytes && bytes.byteLength > 0
          ? { bytes, mimeType: texture.getMimeType() }
          : null,
    });
  }
  return materials;
}

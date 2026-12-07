import {
  Document,
  Logger,
  NodeIO,
  type Material,
  type Node,
  type Texture,
} from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import type { ImportedPartInfo } from '@dreamstudio/shared';
import type { BuiltPart } from './build.js';
import type { MaterialInfo } from './materials.js';
import { IMPORTER_VERSION } from './version.js';

export interface TextureFile {
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
}

export interface GlbInput {
  parts: BuiltPart[];
  materials: Map<string, MaterialInfo>;
  /** Image ID → image file. */
  textures: Map<string, TextureFile>;
  sceneExtras: Record<string, unknown>;
  /** Compress geometry with meshopt (EXT_meshopt_compression + quantization). */
  compress: boolean;
}

/** sRGB (as written in files) → linear (what glTF colour factors expect). */
const srgbToLinear = (c: number): number =>
  c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

/**
 * Writes the built parts as a binary glTF (GLB).
 * One glTF node per part (so the editor can select it); assemblies become parent nodes.
 */
export async function writeGlb(input: GlbInput): Promise<Uint8Array> {
  // ERROR only: quantize() warns for every repeating UV set, which is expected here.
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.ERROR));
  doc.getRoot().getAsset().generator = `DreamStudio importer ${IMPORTER_VERSION}`;
  const buffer = doc.createBuffer();
  const scene = doc.createScene('Cabinet Vision import').setExtras(input.sceneExtras);

  const textures = new Map<string, Texture>();
  const textureFor = (imageId: string | null): Texture | null => {
    if (!imageId) return null;
    const existing = textures.get(imageId);
    if (existing) return existing;
    const file = input.textures.get(imageId);
    if (!file) return null;
    const texture = doc
      .createTexture(file.fileName)
      .setImage(file.bytes)
      .setMimeType(file.mimeType)
      .setURI(file.fileName);
    textures.set(imageId, texture);
    return texture;
  };

  const materials = new Map<string, Material>();
  const materialFor = (materialId: string | null): Material => {
    const key = materialId ?? '__default__';
    const existing = materials.get(key);
    if (existing) return existing;

    const info = materialId ? input.materials.get(materialId) : undefined;
    const texture = textureFor(info?.imageId ?? null);
    // A texture that could not be found falls back to the colour stored with the material.
    const srgb = info
      ? info.imageId && !texture
        ? info.fallbackSrgb
        : info.colorSrgb
      : [0.8, 0.8, 0.8];
    const transparent = info?.transparent ?? false;

    const material = doc
      .createMaterial(info?.name ?? 'Default')
      .setBaseColorFactor([
        srgbToLinear(srgb[0] ?? 0.8),
        srgbToLinear(srgb[1] ?? 0.8),
        srgbToLinear(srgb[2] ?? 0.8),
        transparent ? 0.3 : 1,
      ])
      .setMetallicFactor(0)
      .setRoughnessFactor(transparent ? 0.1 : 0.6)
      .setDoubleSided(true)
      .setExtras({
        cvMaterialId: info?.id ?? null,
        cvTexture: info?.texturePath ?? null,
        cvColor: info?.colorHex ?? null,
        cvSamplerSize: info?.samplerSize ?? null,
      });
    if (transparent) material.setAlphaMode('BLEND');
    if (texture) material.setBaseColorTexture(texture);
    materials.set(key, material);
    return material;
  };

  // Assembly nodes, created on demand so empty assemblies are left out.
  const groups = new Map<string, Node>();
  const groupFor = (path: string[]): Node | null => {
    let parent: Node | null = null;
    for (const id of path) {
      let group = groups.get(id);
      if (!group) {
        group = doc.createNode(id).setExtras({ kind: 'assembly', cvNodeId: id });
        groups.set(id, group);
        if (parent) parent.addChild(group);
        else scene.addChild(group);
      }
      parent = group;
    }
    return parent;
  };

  for (const part of input.parts) {
    const mesh = doc.createMesh(part.name);
    for (const built of part.primitives) {
      const vertexCount = built.positions.length / 3;
      const indices = vertexCount <= 65535 ? Uint16Array.from(built.indices) : built.indices;
      const primitive = doc
        .createPrimitive()
        .setAttribute(
          'POSITION',
          doc.createAccessor().setType('VEC3').setArray(built.positions).setBuffer(buffer),
        )
        .setAttribute(
          'NORMAL',
          doc.createAccessor().setType('VEC3').setArray(built.normals).setBuffer(buffer),
        )
        .setAttribute(
          'TEXCOORD_0',
          doc.createAccessor().setType('VEC2').setArray(built.uvs).setBuffer(buffer),
        )
        .setIndices(doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer))
        .setMaterial(materialFor(built.materialId));
      mesh.addPrimitive(primitive);
    }

    const info: ImportedPartInfo = {
      kind: 'part',
      partId: part.partId,
      category: part.category,
      cvNodeId: part.cvNodeId,
      hiddenByDefault: part.hiddenByDefault,
      assemblyId: part.assemblyPath[part.assemblyPath.length - 1] ?? null,
    };
    const node = doc
      .createNode(part.name)
      .setMesh(mesh)
      .setExtras(info as unknown as Record<string, unknown>);
    (groupFor(part.assemblyPath) ?? scene).addChild(node);
  }

  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  if (input.compress) {
    // Quantize + reorder + compress. three.js decodes this with its built-in meshopt decoder.
    await MeshoptEncoder.ready;
    io.registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  }
  return io.writeBinary(doc);
}

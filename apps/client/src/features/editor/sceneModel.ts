import {
  Box3,
  BufferAttribute,
  Matrix3,
  MeshStandardMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Mesh,
  type Object3D,
} from 'three';
import type { ImportedPartInfo, LibraryMaterial } from '@dreamstudio/shared';
import {
  aliasFor,
  type AliasMap,
  type Assignments,
  type ModelInfo,
  type PartInfo,
  type SourceMaterialInfo,
} from './editorStore';
import { libraryMaterial } from './libraryMaterials';
import { colorMaterial, highlighted } from './materials';

/** What library materials exist and which are remembered, for applyMaterials. */
export interface MaterialContext {
  library: Record<string, LibraryMaterial>;
  aliases: AliasMap;
}

const EMPTY_CONTEXT: MaterialContext = { library: {}, aliases: {} };

const worldPosition = new Vector3();
const worldNormal = new Vector3();
const normalMatrix = new Matrix3();

/**
 * Adds real-world texture coordinates (UV set 1, in metres) to a mesh: each face is
 * projected onto the side of a box it faces most. Upright faces keep "up" as texture up,
 * so library textures (wood grain, tiles) show at their true size and direction.
 */
export function addWorldUvs(mesh: Mesh): void {
  const geometry = mesh.geometry as BufferGeometry;
  if (geometry.getAttribute('uv1')) return;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  if (!position || !normal) return;

  normalMatrix.getNormalMatrix(mesh.matrixWorld);
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    worldPosition.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    worldNormal.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix);
    const ax = Math.abs(worldNormal.x);
    const ay = Math.abs(worldNormal.y);
    const az = Math.abs(worldNormal.z);
    if (ay >= ax && ay >= az) {
      // Floors, countertops, shelves
      uv[i * 2] = worldPosition.x;
      uv[i * 2 + 1] = worldPosition.z;
    } else if (ax >= az) {
      uv[i * 2] = worldPosition.z;
      uv[i * 2 + 1] = worldPosition.y;
    } else {
      uv[i * 2] = worldPosition.x;
      uv[i * 2 + 1] = worldPosition.y;
    }
  }
  geometry.setAttribute('uv1', new BufferAttribute(uv, 2));
}

/** One part of the loaded GLB (one glTF node written by the importer). */
export interface PartEntry {
  key: string;
  object: Object3D;
  meshes: Mesh[];
  /** Each mesh's material as loaded from the file. */
  originals: Map<Mesh, Material | Material[]>;
  info: PartInfo;
}

export interface PartIndex {
  parts: Map<string, PartEntry>;
  /** Materials of the imported file by Cabinet Vision material ID. */
  sourceMaterials: Map<string, Material>;
  /** Box around everything except hidden manufacturing detail. */
  bounds: Box3;
}

/** The part (Cabinet Vision node ID) an object belongs to. */
export function partKeyOf(object: Object3D | null): string | null {
  for (let current = object; current; current = current.parent) {
    const info = current.userData as Partial<ImportedPartInfo>;
    if (info.kind === 'part' && info.cvNodeId) return info.cvNodeId;
  }
  return null;
}

/** False if the object or any parent is hidden (three.js raycasting also hits hidden objects). */
export function isVisibleInScene(object: Object3D | null): boolean {
  for (let current = object; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

/** Finds every part, its meshes, original materials, and size. */
export function buildPartIndex(root: Object3D): PartIndex {
  root.updateWorldMatrix(true, true);
  const parts = new Map<string, PartEntry>();
  const sourceMaterials = new Map<string, Material>();
  const bounds = new Box3();
  const box = new Box3();
  const size = new Vector3();

  root.traverse((object) => {
    const data = object.userData as Partial<ImportedPartInfo>;
    if (data.kind !== 'part' || !data.cvNodeId) return;

    const meshes: Mesh[] = [];
    object.traverse((child) => {
      if ((child as Mesh).isMesh) meshes.push(child as Mesh);
    });

    const originals = new Map<Mesh, Material | Material[]>();
    let sourceMaterialId: string | null = null;
    let sourceMaterialName: string | null = null;
    for (const mesh of meshes) {
      // The loaded scene is cached between visits: always remember the very first material.
      const original = (mesh.userData.originalMaterial ??= mesh.material) as Material | Material[];
      originals.set(mesh, original);
      addWorldUvs(mesh);
      // Shadows only appear when a light casts them (the sun, if shadows are on).
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const first = Array.isArray(original) ? original[0] : original;
      const id = (first?.userData as { cvMaterialId?: string } | undefined)?.cvMaterialId ?? null;
      if (id && first) {
        sourceMaterialId ??= id;
        sourceMaterialName ??= first.name || null;
        if (!sourceMaterials.has(id)) sourceMaterials.set(id, first);
      }
    }

    box.setFromObject(object);
    const empty = box.isEmpty();
    box.getSize(size);
    const hiddenByDefault = Boolean(data.hiddenByDefault);
    if (!hiddenByDefault && !empty) bounds.union(box);

    parts.set(data.cvNodeId, {
      key: data.cvNodeId,
      object,
      meshes,
      originals,
      info: {
        key: data.cvNodeId,
        name: object.name,
        category: data.category ?? 'UNKNOWN',
        partId: data.partId ?? null,
        hiddenByDefault,
        sourceMaterialId,
        sourceMaterialName,
        sizeMm: empty
          ? [0, 0, 0]
          : [Math.round(size.x * 1000), Math.round(size.y * 1000), Math.round(size.z * 1000)],
        boundsMin: empty ? [0, 0, 0] : [box.min.x, box.min.y, box.min.z],
        boundsMax: empty ? [0, 0, 0] : [box.max.x, box.max.y, box.max.z],
      },
    });
  });

  if (bounds.isEmpty()) bounds.setFromObject(root);
  return { parts, sourceMaterials, bounds };
}

/** Small picture of a texture for the material picker. */
function texturePreview(image: unknown): string | null {
  if (!image) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image as CanvasImageSource, 0, 0, 64, 64);
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    return null;
  }
}

/** Plain data about the model for the panels outside the 3D view. */
export function modelInfoFromIndex(index: PartIndex): ModelInfo {
  const parts: Record<string, PartInfo> = {};
  for (const [key, entry] of index.parts) parts[key] = entry.info;

  const sourceMaterials: SourceMaterialInfo[] = [...index.sourceMaterials.entries()]
    .map(([id, material]) => {
      const standard = material as MeshStandardMaterial;
      return {
        id,
        name: material.name || id,
        color: standard.color ? `#${standard.color.getHexString()}` : '#cccccc',
        previewUrl: texturePreview(standard.map?.image),
        transparent: material.transparent,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const { min, max } = index.bounds;
  const ceilings = Object.values(parts).filter((part) => part.category === 'CEIL');
  const ceilingY =
    ceilings.length > 0 ? Math.min(...ceilings.map((part) => part.boundsMin[1])) : max.y;

  return {
    parts,
    sourceMaterials,
    roomMin: [min.x, min.y, min.z],
    roomMax: [max.x, max.y, max.z],
    ceilingY,
    floorY: min.y,
  };
}

/**
 * Shows each part's material: its chosen one, else its remembered library material,
 * else its original. Selected parts are tinted blue.
 */
export function applyMaterials(
  index: PartIndex,
  assignments: Assignments,
  selected: Set<string>,
  context: MaterialContext = EMPTY_CONTEXT,
) {
  for (const entry of index.parts.values()) {
    const assignment = assignments[entry.key];
    const isSelected = selected.has(entry.key);
    const libraryId =
      assignment?.type === 'library'
        ? assignment.materialId
        : assignment
          ? undefined
          : aliasFor(entry.info, context.aliases);
    const library = libraryId ? context.library[libraryId] : undefined;
    for (const mesh of entry.meshes) {
      const original = entry.originals.get(mesh) ?? mesh.material;
      let base: Material | Material[] = original;
      if (library) {
        base = libraryMaterial(library);
      } else if (assignment?.type === 'source') {
        base = index.sourceMaterials.get(assignment.materialId) ?? original;
      } else if (assignment?.type === 'color') {
        base = colorMaterial(assignment.color, assignment.finish);
      }
      mesh.material = isSelected
        ? Array.isArray(base)
          ? base.map(highlighted)
          : highlighted(base)
        : base;
    }
  }
}

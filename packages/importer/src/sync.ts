import { getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import type { ImportedPartInfo, MaterialAssignment, SceneData } from '@dreamstudio/shared';

type Vec3 = [number, number, number];

/** One part of an imported design: what it is and where it is (world box, metres). */
export interface PartRecord {
  /** Cabinet Vision node ID — the key editor choices are saved under. */
  key: string;
  category: string;
  min: Vec3;
  max: Vec3;
  /** Name of its (first) Cabinet Vision material, e.g. "8355 Sf Leon Wood Light". */
  materialName: string | null;
}

export interface PartIndex {
  parts: PartRecord[];
  /** Cabinet Vision material ID of this file → material name (IDs are numbered per export). */
  materialNames: Record<string, string>;
}

/** Reads every part's box and material from a GLB written by the importer. */
export async function readPartIndex(glb: Uint8Array): Promise<PartIndex> {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const document = await io.readBinary(glb);
  const root = document.getRoot();

  const materialNames: Record<string, string> = {};
  for (const material of root.listMaterials()) {
    const id = (material.getExtras() as { cvMaterialId?: unknown }).cvMaterialId;
    if (typeof id === 'string') materialNames[id] = material.getName();
  }

  const parts: PartRecord[] = [];
  for (const node of root.listNodes()) {
    const info = node.getExtras() as Partial<ImportedPartInfo>;
    if (info.kind !== 'part' || !info.cvNodeId || !node.getMesh()) continue;
    const { min, max } = getBounds(node);
    const material = node.getMesh()?.listPrimitives()[0]?.getMaterial() ?? null;
    parts.push({
      key: info.cvNodeId,
      category: info.category ?? '',
      min: [min[0], min[1], min[2]],
      max: [max[0], max[1], max[2]],
      materialName: material?.getName() ?? null,
    });
  }
  return { parts, materialNames };
}

/** Parts count as "the same place / size" within this distance (metres). */
export const MATCH_TOLERANCE_M = 0.0015;

const size = (part: PartRecord): Vec3 => [
  part.max[0] - part.min[0],
  part.max[1] - part.min[1],
  part.max[2] - part.min[2],
];
const near = (a: number[], b: number[], tolerance = MATCH_TOLERANCE_M) =>
  a.every((value, i) => Math.abs(value - b[i]!) <= tolerance);
const sameSize = (a: PartRecord, b: PartRecord) => near(size(a), size(b));
const samePlace = (a: PartRecord, b: PartRecord) => near(a.min, b.min) && near(a.max, b.max);
const distance = (a: PartRecord, b: PartRecord) =>
  [0, 1, 2].reduce(
    (sum, i) => sum + Math.abs(a.min[i]! - b.min[i]!) + Math.abs(a.max[i]! - b.max[i]!),
    0,
  );

/** Closer is better; among twins in the same box, the one with the same material wins. */
const score = (old: PartRecord, part: PartRecord) =>
  distance(old, part) + (old.materialName === part.materialName ? 0 : 1);

export interface PartMatches {
  /** New part key → old part key. */
  pairs: Map<string, string>;
  sameId: number;
  samePlace: number;
  moved: number;
}

/**
 * Finds each new part's counterpart in the old version:
 * 1. same Cabinet Vision ID, type and size (if IDs stay the same between exports);
 * 2. same type, place and size (±1.5 mm) — works even when IDs change;
 * 3. moved: same type, size and material, and only one such old part is left.
 */
export function matchParts(oldParts: PartRecord[], newParts: PartRecord[]): PartMatches {
  const pairs = new Map<string, string>();
  const used = new Set<string>();
  let sameId = 0;
  let placeMatches = 0;
  let moved = 0;

  const oldByKey = new Map(oldParts.map((part) => [part.key, part]));
  for (const part of newParts) {
    const old = oldByKey.get(part.key);
    if (old && old.category === part.category && sameSize(old, part)) {
      pairs.set(part.key, old.key);
      used.add(old.key);
      sameId++;
    }
  }

  const unusedByCategory = new Map<string, PartRecord[]>();
  for (const old of oldParts) {
    if (used.has(old.key)) continue;
    const list = unusedByCategory.get(old.category) ?? [];
    list.push(old);
    unusedByCategory.set(old.category, list);
  }
  const take = (old: PartRecord) => {
    used.add(old.key);
    const list = unusedByCategory.get(old.category);
    if (list) list.splice(list.indexOf(old), 1);
  };

  for (const part of newParts) {
    if (pairs.has(part.key)) continue;
    let best: PartRecord | null = null;
    for (const old of unusedByCategory.get(part.category) ?? []) {
      if (samePlace(old, part) && (!best || score(old, part) < score(best, part))) best = old;
    }
    if (best) {
      pairs.set(part.key, best.key);
      take(best);
      placeMatches++;
    }
  }

  for (const part of newParts) {
    if (pairs.has(part.key)) continue;
    const candidates = (unusedByCategory.get(part.category) ?? []).filter(
      (old) => sameSize(old, part) && old.materialName === part.materialName,
    );
    if (candidates.length === 1) {
      pairs.set(part.key, candidates[0]!.key);
      take(candidates[0]!);
      moved++;
    }
  }

  return { pairs, sameId, samePlace: placeMatches, moved };
}

export interface CarryOverResult {
  data: SceneData;
  parts: {
    total: number;
    sameId: number;
    samePlace: number;
    moved: number;
    added: number;
    removed: number;
  };
  materials: { carried: number; dropped: number };
  furniture: number;
  lights: number;
  views: number;
  ceilings: number;
  windows: number;
  wallPanels: number;
}

/**
 * The editor choices of an old version, moved onto a new version: material choices follow
 * their matched part (file materials are found again by name, since their IDs are numbered
 * per export); furniture, lights and views are copied as they are (they are in room
 * coordinates, not tied to parts).
 */
export function carryOverScene(
  oldData: SceneData,
  oldIndex: PartIndex,
  newIndex: PartIndex,
): CarryOverResult {
  const matches = matchParts(oldIndex.parts, newIndex.parts);
  const newKeyFor = new Map<string, string>();
  for (const [newKey, oldKey] of matches.pairs) newKeyFor.set(oldKey, newKey);
  const newMaterialIdFor = new Map<string, string>();
  for (const [id, name] of Object.entries(newIndex.materialNames)) {
    if (!newMaterialIdFor.has(name)) newMaterialIdFor.set(name, id);
  }

  const materials: Record<string, MaterialAssignment> = {};
  let carried = 0;
  let dropped = 0;
  for (const [oldKey, assignment] of Object.entries(oldData.materials)) {
    const newKey = newKeyFor.get(oldKey);
    if (!newKey) {
      dropped++;
      continue;
    }
    if (assignment.type === 'source') {
      const name = oldIndex.materialNames[assignment.materialId];
      const materialId = name === undefined ? undefined : newMaterialIdFor.get(name);
      if (!materialId) {
        dropped++;
        continue;
      }
      materials[newKey] = { type: 'source', materialId };
    } else {
      materials[newKey] = assignment;
    }
    carried++;
  }

  const furniture = oldData.furniture ?? [];
  const views = oldData.views ?? [];
  const ceilings = oldData.ceilings ?? [];
  const windows = oldData.windows ?? [];
  const wallPanels = oldData.wallPanels ?? [];
  // Room additions are in room coordinates, like furniture: copied as they are.
  const data: SceneData = {
    schemaVersion: 1,
    materials,
    ...(oldData.lighting ? { lighting: oldData.lighting } : {}),
    ...(furniture.length ? { furniture } : {}),
    ...(views.length ? { views } : {}),
    ...(ceilings.length ? { ceilings } : {}),
    ...(windows.length ? { windows } : {}),
    ...(wallPanels.length ? { wallPanels } : {}),
    ...(oldData.outsideView ? { outsideView: oldData.outsideView } : {}),
  };
  const matched = matches.pairs.size;
  return {
    data,
    parts: {
      total: newIndex.parts.length,
      sameId: matches.sameId,
      samePlace: matches.samePlace,
      moved: matches.moved,
      added: newIndex.parts.length - matched,
      removed: oldIndex.parts.length - matched,
    },
    materials: { carried, dropped },
    furniture: furniture.length,
    lights: oldData.lighting?.lights.length ?? 0,
    views: views.length,
    ceilings: ceilings.length,
    windows: windows.length,
    wallPanels: wallPanels.length,
  };
}

import type {
  ColladaDocument,
  ColladaGeometry,
  ColladaInstanceGeometry,
  ColladaNode,
  ColladaPrimitive,
} from './collada/types.js';
import { newellNormal, triangulatePolygon, type Vec3 } from './geometry/triangulate.js';
import type { UvMode } from './materials.js';
import { det3, identity, multiply, scaling, type Mat4 } from './math.js';
import { HIDDEN_BY_DEFAULT_CATEGORIES, parsePartName } from './names.js';

export interface BuildOptions {
  includeHiddenParts: boolean;
  /** Face holes up to this size (largest extent, mm) are filled: drill holes customers never see. */
  smallHoleMaxMm: number;
  /** Faces meeting at a smaller angle get smooth shading; sharper edges stay crisp. */
  creaseAngleDeg: number;
}

export interface BuiltPrimitive {
  materialId: string | null;
  /** Metres, Y-up, world space. */
  positions: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  uvs: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
  triangles: number;
}

export interface BuiltPart {
  cvNodeId: string;
  name: string;
  partId: string | null;
  category: string;
  hiddenByDefault: boolean;
  /** IDs of the Cabinet Vision assemblies above this part, outermost first. */
  assemblyPath: string[];
  primitives: BuiltPrimitive[];
}

export interface CategoryStats {
  parts: number;
  triangles: number;
  hiddenByDefault: boolean;
}

export interface BuildResult {
  parts: BuiltPart[];
  totalParts: number;
  categories: Map<string, CategoryStats>;
  /** Material ID → number of parts using it. */
  materialUse: Map<string, number>;
  holesFilled: number;
  holesKept: number;
  degeneratePolygons: number;
  boundsMin: Vec3;
  boundsMax: Vec3;
  warnings: string[];
}

interface Ring {
  pos: number[];
  uv: number[];
}

/** Converts the file's up axis to Y-up (glTF / three.js). */
function upAxisMatrix(upAxis: ColladaDocument['asset']['upAxis']): Mat4 {
  const m = identity();
  if (upAxis === 'Z_UP') {
    // (x, y, z) → (x, z, −y)
    m.set([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1]);
  } else if (upAxis === 'X_UP') {
    // (x, y, z) → (−y, x, z)
    m.set([0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  return m;
}

/** Walks the visual scene and turns every placed geometry into world-space triangles. */
export function buildParts(
  doc: ColladaDocument,
  options: BuildOptions,
  uvModeFor: (materialId: string | null) => UvMode,
): BuildResult {
  const result: BuildResult = {
    parts: [],
    totalParts: 0,
    categories: new Map(),
    materialUse: new Map(),
    holesFilled: 0,
    holesKept: 0,
    degeneratePolygons: 0,
    boundsMin: [Infinity, Infinity, Infinity],
    boundsMax: [-Infinity, -Infinity, -Infinity],
    warnings: [],
  };
  const warnOnce = new Set<string>();
  const warn = (message: string) => {
    if (!warnOnce.has(message)) {
      warnOnce.add(message);
      result.warnings.push(message);
    }
  };

  const roots =
    (doc.sceneId ? doc.visualScenes.get(doc.sceneId) : undefined) ??
    doc.visualScenes.values().next().value ??
    [];
  if (roots.length === 0) warn('The file has no visual scene, so no parts could be placed.');

  const unit = doc.asset.unitMetres;
  const rootMatrix = multiply(upAxisMatrix(doc.asset.upAxis), scaling(unit, unit, unit));

  const emitPart = (
    node: ColladaNode,
    instance: ColladaInstanceGeometry,
    world: Mat4,
    assemblyPath: string[],
  ) => {
    result.totalParts++;
    const name = node.name || node.id;
    const parsed = node.part ?? parsePartName(name);
    const { category, partId } = parsed;
    const hiddenByDefault =
      node.part?.hiddenByDefault ?? HIDDEN_BY_DEFAULT_CATEGORIES.has(category);
    const stats = result.categories.get(category) ?? { parts: 0, triangles: 0, hiddenByDefault };
    stats.parts++;
    result.categories.set(category, stats);
    if (hiddenByDefault && !options.includeHiddenParts) return;

    const geometry = doc.geometries.get(instance.geometryId);
    if (!geometry) {
      warn(`Geometry "${instance.geometryId}" is missing from the file.`);
      return;
    }

    const primitives: BuiltPrimitive[] = [];
    for (const primitive of geometry.primitives) {
      const symbol = primitive.materialSymbol;
      const materialId = symbol
        ? (instance.materialBindings.get(symbol) ?? (doc.materials.has(symbol) ? symbol : null))
        : null;
      const built = buildPrimitive(
        geometry,
        primitive,
        world,
        uvModeFor(materialId),
        options,
        result,
      );
      if (!built) continue;
      built.materialId = materialId;
      primitives.push(built);
      stats.triangles += built.triangles;
      if (materialId)
        result.materialUse.set(materialId, (result.materialUse.get(materialId) ?? 0) + 1);
      for (let i = 0; i < built.positions.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          const value = built.positions[i + k];
          if (value < result.boundsMin[k]) result.boundsMin[k] = value;
          if (value > result.boundsMax[k]) result.boundsMax[k] = value;
        }
      }
    }
    if (primitives.length > 0) {
      result.parts.push({
        cvNodeId: node.id,
        name,
        partId,
        category,
        hiddenByDefault,
        assemblyPath,
        primitives,
      });
    }
  };

  const visit = (node: ColladaNode, parentWorld: Mat4, groupPath: string[], depth: number) => {
    if (depth > 64) {
      warn('The scene is nested too deeply; some parts were skipped.');
      return;
    }
    const world = multiply(parentWorld, node.matrix);
    // Nodes with child nodes are assemblies (room, wall run, cabinet…).
    const path = node.children.length > 0 ? [...groupPath, node.id] : groupPath;
    for (const instance of node.instanceGeometries) emitPart(node, instance, world, path);
    for (const ref of node.instanceNodes) {
      const target = doc.nodesById.get(ref);
      if (target) visit(target, world, path, depth + 1);
      else warn(`Node "${ref}" is referenced but missing from the file.`);
    }
    for (const child of node.children) visit(child, world, path, depth + 1);
  };

  for (const root of roots) visit(root, rootMatrix, [], 0);

  if (result.parts.length === 0) {
    result.boundsMin = [0, 0, 0];
    result.boundsMax = [0, 0, 0];
  }
  return result;
}

function buildPrimitive(
  geometry: ColladaGeometry,
  primitive: ColladaPrimitive,
  world: Mat4,
  uvMode: UvMode,
  options: BuildOptions,
  counters: Pick<BuildResult, 'holesFilled' | 'holesKept' | 'degeneratePolygons'>,
): BuiltPrimitive | null {
  const vertexInput = primitive.inputs.find((input) => input.semantic === 'VERTEX');
  if (!vertexInput) return null;
  const positionSource = geometry.sources.get(
    geometry.vertices.get(vertexInput.sourceId) ?? vertexInput.sourceId,
  );
  if (!positionSource) return null;

  const uvInput = primitive.inputs
    .filter((input) => input.semantic === 'TEXCOORD')
    .sort((a, b) => a.set - b.set)[0];
  const uvSource = uvInput ? geometry.sources.get(uvInput.sourceId) : undefined;
  const stride = primitive.stride;
  const vertexOffset = vertexInput.offset;
  const uvOffset = uvInput && uvSource ? uvInput.offset : -1;

  // World positions (metres, Y-up) of every position in the source.
  const src = positionSource.data;
  const srcStride = positionSource.stride;
  const positionCount = Math.floor(src.length / srcStride);
  const wp = new Float64Array(positionCount * 3);
  for (let i = 0; i < positionCount; i++) {
    const x = src[i * srcStride];
    const y = src[i * srcStride + 1];
    const z = src[i * srcStride + 2];
    wp[i * 3] = world[0] * x + world[1] * y + world[2] * z + world[3];
    wp[i * 3 + 1] = world[4] * x + world[5] * y + world[6] * z + world[7];
    wp[i * 3 + 2] = world[8] * x + world[9] * y + world[10] * z + world[11];
  }
  const mirrored = det3(world) < 0;

  const faceUnit: number[] = [];
  const faceWeighted: number[] = [];
  const positionFaces: number[][] = [];
  const cornerFace: number[] = [];
  const cornerPos: number[] = [];
  const cornerUv: number[] = [];

  const readRing = (data: Int32Array, start: number, corners: number): Ring => {
    const ring: Ring = { pos: new Array<number>(corners), uv: new Array<number>(corners) };
    for (let k = 0; k < corners; k++) {
      const base = start + k * stride;
      ring.pos[k] = data[base + vertexOffset];
      ring.uv[k] = uvOffset >= 0 ? data[base + uvOffset] : -1;
    }
    return ring;
  };

  const ringExtentMm = (ring: Ring): number => {
    let extent = 0;
    for (let axis = 0; axis < 3; axis++) {
      let min = Infinity;
      let max = -Infinity;
      for (const p of ring.pos) {
        const value = wp[p * 3 + axis];
        if (value < min) min = value;
        if (value > max) max = value;
      }
      extent = Math.max(extent, max - min);
    }
    return extent * 1000;
  };

  const addPolygon = (outer: Ring, holes: Ring[]) => {
    if (outer.pos.length < 3) return;
    if (mirrored) {
      outer.pos.reverse();
      outer.uv.reverse();
      for (const hole of holes) {
        hole.pos.reverse();
        hole.uv.reverse();
      }
    }

    const keptHoles: Ring[] = [];
    for (const hole of holes) {
      if (hole.pos.length < 3) continue;
      if (ringExtentMm(hole) <= options.smallHoleMaxMm) counters.holesFilled++;
      else {
        keptHoles.push(hole);
        counters.holesKept++;
      }
    }

    const rings = [outer, ...keptHoles];
    const coords: number[] = [];
    const holeStarts: number[] = [];
    const ringPos: number[] = [];
    const ringUv: number[] = [];
    rings.forEach((ring, index) => {
      if (index > 0) holeStarts.push(ringPos.length);
      for (let k = 0; k < ring.pos.length; k++) {
        const p = ring.pos[k];
        coords.push(wp[p * 3], wp[p * 3 + 1], wp[p * 3 + 2]);
        ringPos.push(p);
        ringUv.push(ring.uv[k]);
      }
    });

    const weighted = newellNormal(coords, 0, outer.pos.length);
    const length = Math.hypot(weighted[0], weighted[1], weighted[2]);
    if (length < 1e-12) {
      counters.degeneratePolygons++;
      return;
    }
    const unit: Vec3 = [weighted[0] / length, weighted[1] / length, weighted[2] / length];
    const triangles =
      outer.pos.length === 3 && keptHoles.length === 0
        ? [0, 1, 2]
        : triangulatePolygon(coords, holeStarts, unit);
    if (triangles.length === 0) {
      counters.degeneratePolygons++;
      return;
    }

    const face = faceUnit.length / 3;
    faceUnit.push(unit[0], unit[1], unit[2]);
    faceWeighted.push(weighted[0], weighted[1], weighted[2]);
    for (const p of new Set(ringPos)) {
      (positionFaces[p] ??= []).push(face);
    }
    for (const corner of triangles) {
      cornerFace.push(face);
      cornerPos.push(ringPos[corner]);
      cornerUv.push(ringUv[corner]);
    }
  };

  // ---- Read polygons in all three COLLADA layouts ----
  if (primitive.kind === 'triangles' && primitive.indices) {
    const triangleCount = Math.floor(primitive.indices.length / (3 * stride));
    for (let t = 0; t < triangleCount; t++)
      addPolygon(readRing(primitive.indices, t * 3 * stride, 3), []);
  } else if (primitive.kind === 'polylist' && primitive.indices && primitive.vcount) {
    let cursor = 0;
    for (const corners of primitive.vcount) {
      addPolygon(readRing(primitive.indices, cursor, corners), []);
      cursor += corners * stride;
    }
  } else if (primitive.kind === 'polygons') {
    for (const polygon of primitive.polygons) {
      addPolygon(
        readRing(polygon.outer, 0, Math.floor(polygon.outer.length / stride)),
        polygon.holes.map((hole) => readRing(hole, 0, Math.floor(hole.length / stride))),
      );
    }
  }

  if (cornerFace.length === 0) return null;

  // ---- Normals: average neighbouring faces that meet at less than the crease angle ----
  const cosCrease = Math.cos((options.creaseAngleDeg * Math.PI) / 180);
  const normalCache = new Map<number, Vec3>();
  const vertexIndex = new Map<string, number>();
  const outPositions: number[] = [];
  const outNormals: number[] = [];
  const outUvs: number[] = [];
  const outIndices = new Uint32Array(cornerFace.length);
  const uvData = uvSource?.data;
  const uvStride = uvSource?.stride ?? 2;

  for (let c = 0; c < cornerFace.length; c++) {
    const face = cornerFace[c];
    const p = cornerPos[c];
    const uvIndex = cornerUv[c];

    const cacheKey = face * positionCount + p;
    let normal = normalCache.get(cacheKey);
    if (!normal) {
      const fx = faceUnit[face * 3];
      const fy = faceUnit[face * 3 + 1];
      const fz = faceUnit[face * 3 + 2];
      let nx = 0;
      let ny = 0;
      let nz = 0;
      for (const other of positionFaces[p] ?? []) {
        const dot =
          fx * faceUnit[other * 3] + fy * faceUnit[other * 3 + 1] + fz * faceUnit[other * 3 + 2];
        if (dot >= cosCrease) {
          nx += faceWeighted[other * 3];
          ny += faceWeighted[other * 3 + 1];
          nz += faceWeighted[other * 3 + 2];
        }
      }
      const length = Math.hypot(nx, ny, nz);
      normal = length > 0 ? [nx / length, ny / length, nz / length] : [fx, fy, fz];
      normalCache.set(cacheKey, normal);
    }

    let u = 0;
    let v = 0;
    if (uvData && uvIndex >= 0) {
      u = uvData[uvIndex * uvStride];
      v = uvData[uvIndex * uvStride + 1];
    }
    // glTF puts the texture origin top-left, COLLADA bottom-left: flip v.
    if (uvMode === 'fit') {
      u = (u + 1) / 2;
      v = (1 - v) / 2;
    } else {
      v = 1 - v;
    }

    // Merge corners by value: Cabinet Vision gives every triangle corner its own UV entry,
    // even when the values are identical.
    const key = `${p}/${Math.round(u * 1e5)}/${Math.round(v * 1e5)}/${Math.round(normal[0] * 1e4)}/${Math.round(normal[1] * 1e4)}/${Math.round(normal[2] * 1e4)}`;
    let index = vertexIndex.get(key);
    if (index === undefined) {
      index = outPositions.length / 3;
      vertexIndex.set(key, index);
      outPositions.push(wp[p * 3], wp[p * 3 + 1], wp[p * 3 + 2]);
      outNormals.push(normal[0], normal[1], normal[2]);
      outUvs.push(u, v);
    }
    outIndices[c] = index;
  }

  return {
    materialId: null,
    positions: Float32Array.from(outPositions),
    normals: Float32Array.from(outNormals),
    uvs: Float32Array.from(outUvs),
    indices: outIndices,
    triangles: outIndices.length / 3,
  };
}

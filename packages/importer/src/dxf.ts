import type {
  ColladaDocument,
  ColladaEffect,
  ColladaGeometry,
  ColladaMaterial,
  ColladaNode,
} from './collada/types.js';
import { ImportError } from './errors.js';
import { identity } from './math.js';

/**
 * Cabinet Vision DXF export: every part is a POLYLINE "polyface mesh" (flag 64) on a layer named
 * after its board build-up, e.g. `18mm_-_6467_SF___16mm_MR___6467_SF` (decor 6467 SF on both
 * faces of a 16 mm MR core). No textures, no part names; units usually not stated (inches).
 *
 * The DXF is turned into the same in-memory document as a COLLADA file, so normals, report and
 * GLB come from the same tested pipeline.
 */

/** Metres per unit for the DXF `$INSUNITS` codes we expect. */
const INSUNITS_METRES: Record<number, number> = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1 };
const INCH = 0.0254;
/** Vertices further out than this are placeholders written by the exporter (±6.8e38). */
const MAX_COORDINATE = 1e6;

export type DxfLayerKind =
  'board' | 'banding' | 'connector' | 'hinge' | 'wall' | 'ignore' | 'unassigned';

/** What a layer holds, from its name. Connectors (minifix, dowels) and "ignore" layers are hidden. */
export function classifyLayer(layer: string): DxfLayerKind {
  const name = layer.toLowerCase();
  if (/ignore/.test(name)) return 'ignore';
  if (/minifix|dowel|confirmat|screw|cam[ _-]?lock|connector/.test(name)) return 'connector';
  if (/sensys|hinge|crank/.test(name)) return 'hinge';
  if (/banding|edge/.test(name)) return 'banding';
  if (/wall/.test(name)) return 'wall';
  if (/not[ _]assigned/.test(name)) return 'unassigned';
  return 'board';
}

const KIND_INFO: Record<
  DxfLayerKind,
  { category: string; hidden: boolean; color: [number, number, number] }
> = {
  board: { category: 'BOARD', hidden: false, color: [0.86, 0.84, 0.8] },
  banding: { category: 'BANDING', hidden: false, color: [0.8, 0.78, 0.74] },
  connector: { category: 'CONNECTOR', hidden: true, color: [0.55, 0.55, 0.57] },
  hinge: { category: 'HINGE', hidden: false, color: [0.65, 0.66, 0.68] },
  wall: { category: 'WALL', hidden: false, color: [0.93, 0.93, 0.91] },
  ignore: { category: 'IGNORE', hidden: true, color: [0.7, 0.7, 0.7] },
  unassigned: { category: 'UNASSIGNED', hidden: false, color: [0.75, 0.75, 0.75] },
};

/** `18mm_-_6467_SF___16mm_MR___6467_SF` → `18mm - 6467 SF / 16mm MR / 6467 SF` */
export function readableLayerName(layer: string): string {
  return layer.replace(/___/g, ' / ').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

interface Polyface {
  layer: string;
  vertices: number[]; // x, y, z per vertex, file units
  faces: number[][]; // 0-based vertex indices per face (3 or 4)
}

export interface DxfDocument {
  document: ColladaDocument;
  /** Metres per DXF unit, and whether it came from the file or was assumed. */
  unitMetres: number;
  unitsFromFile: boolean;
  placeholderVertices: number;
  skippedFaces: number;
  warnings: string[];
}

/** Reads the polyface meshes of a DXF (ASCII). */
export function parseDxf(text: string): DxfDocument {
  const lines = text.split(/\r?\n/);
  const polyfaces: Polyface[] = [];
  let insUnits: number | null = null;
  let placeholderVertices = 0;
  let skippedFaces = 0;

  let section: string | null = null;
  let headerVariable: string | null = null;
  let entity: string | null = null;
  let inPolyline = false;
  let polylineFlags = 0;
  let polylineLayer = '';
  let current: Polyface | null = null;
  // Index map: file vertex number (1-based) → kept vertex, or -1 for placeholders.
  let vertexMap: number[] = [];
  // The VERTEX being read.
  let vertexFlags = 0;
  let vertex: [number, number, number] = [0, 0, 0];
  let faceIndices: number[] = [];

  const finishVertex = () => {
    if (entity !== 'VERTEX' || !current) return;
    if (vertexFlags & 64 && vertexFlags & 128) {
      if (vertex.some((value) => !Number.isFinite(value) || Math.abs(value) > MAX_COORDINATE)) {
        placeholderVertices++;
        vertexMap.push(-1);
      } else {
        vertexMap.push(current.vertices.length / 3);
        current.vertices.push(vertex[0], vertex[1], vertex[2]);
      }
    } else if (vertexFlags & 128) {
      const face: number[] = [];
      let valid = true;
      for (const number of faceIndices) {
        if (number === 0) continue; // unused 4th corner of a triangle
        const mapped = vertexMap[Math.abs(number) - 1];
        if (mapped === undefined || mapped < 0) valid = false;
        else face.push(mapped);
      }
      if (valid && face.length >= 3) current.faces.push(face);
      else skippedFaces++;
    }
  };

  const finishPolyline = () => {
    if (current && current.faces.length > 0) polyfaces.push(current);
    current = null;
    inPolyline = false;
  };

  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number.parseInt(lines[i]!.trim(), 10);
    const value = lines[i + 1]!.trim();
    if (Number.isNaN(code)) continue;

    if (code === 0) {
      finishVertex();
      if (value === 'POLYLINE') {
        finishPolyline();
        inPolyline = true;
        polylineFlags = 0;
        polylineLayer = '';
      } else if (value === 'VERTEX') {
        // The POLYLINE header is complete at its first vertex.
        if (inPolyline && !current && polylineFlags & 64) {
          current = { layer: polylineLayer || '0', vertices: [], faces: [] };
          vertexMap = [];
        }
      } else {
        finishPolyline(); // SEQEND, ENDSEC or any other entity
        if (value === 'ENDSEC') section = null;
      }
      entity = value;
      vertexFlags = 0;
      vertex = [0, 0, 0];
      faceIndices = [];
      continue;
    }

    if (entity === 'SECTION' && code === 2) {
      section = value;
      continue;
    }
    if (section === 'HEADER') {
      if (code === 9) headerVariable = value;
      else if (headerVariable === '$INSUNITS' && code === 70) insUnits = Number(value);
      continue;
    }
    if (section !== 'ENTITIES') continue;

    if (entity === 'POLYLINE') {
      if (code === 8) polylineLayer = value;
      else if (code === 70) polylineFlags = Number(value);
    } else if (entity === 'VERTEX' && current) {
      if (code === 70) vertexFlags = Number(value);
      else if (code === 10) vertex[0] = Number(value);
      else if (code === 20) vertex[1] = Number(value);
      else if (code === 30) vertex[2] = Number(value);
      else if (code >= 71 && code <= 74) faceIndices.push(Number(value));
    }
  }
  finishVertex();
  finishPolyline();

  if (polyfaces.length === 0) {
    throw new ImportError(
      'This DXF has no 3D parts (polyface meshes). Export it again from Cabinet Vision as a 3D DXF, or use the ZIP / .vok export.',
    );
  }

  const warnings: string[] = [];
  let unitMetres = insUnits !== null ? INSUNITS_METRES[insUnits] : undefined;
  const unitsFromFile = unitMetres !== undefined;
  if (unitMetres === undefined) {
    unitMetres = INCH;
    warnings.push('The DXF does not state its units; inches were assumed (Cabinet Vision).');
  }
  if (placeholderVertices > 0) {
    warnings.push(
      `${placeholderVertices} placeholder vertices (far outside the design) were ignored.`,
    );
  }
  if (skippedFaces > 0) warnings.push(`${skippedFaces} faces with missing corners were skipped.`);

  return {
    document: toDocument(polyfaces, unitMetres),
    unitMetres,
    unitsFromFile,
    placeholderVertices,
    skippedFaces,
    warnings,
  };
}

/** Builds the in-memory document: one material per layer, one node + geometry per part. */
function toDocument(polyfaces: Polyface[], unitMetres: number): ColladaDocument {
  const effects = new Map<string, ColladaEffect>();
  const materials = new Map<string, ColladaMaterial>();
  const geometries = new Map<string, ColladaGeometry>();
  const nodesById = new Map<string, ColladaNode>();
  const roots: ColladaNode[] = [];
  const materialForLayer = new Map<string, string>();
  const layerCounts = new Map<string, number>();

  polyfaces.forEach((polyface, index) => {
    const kind = classifyLayer(polyface.layer);
    const info = KIND_INFO[kind];
    let materialId = materialForLayer.get(polyface.layer);
    if (!materialId) {
      materialId = `dxf-layer-${materialForLayer.size + 1}`;
      materialForLayer.set(polyface.layer, materialId);
      effects.set(`${materialId}-effect`, {
        id: `${materialId}-effect`,
        diffuseColor: [...info.color, 1],
        diffuseImageId: null,
        samplerSize: null,
        transparent: false,
      });
      materials.set(materialId, {
        id: materialId,
        name: polyface.layer,
        effectId: `${materialId}-effect`,
        label: readableLayerName(polyface.layer),
      });
    }

    const faces = polyface.faces;
    const vcount = new Int32Array(faces.length);
    const indices = new Int32Array(faces.reduce((sum, face) => sum + face.length, 0));
    let cursor = 0;
    faces.forEach((face, f) => {
      vcount[f] = face.length;
      for (const vertex of face) indices[cursor++] = vertex;
    });
    const geometryId = `dxf-geometry-${index + 1}`;
    geometries.set(geometryId, {
      id: geometryId,
      name: null,
      sources: new Map([
        ['positions', { id: 'positions', data: Float32Array.from(polyface.vertices), stride: 3 }],
      ]),
      vertices: new Map([['vertices', 'positions']]),
      primitives: [
        {
          kind: 'polylist',
          materialSymbol: 'material',
          inputs: [{ semantic: 'VERTEX', sourceId: 'vertices', offset: 0, set: 0 }],
          stride: 1,
          vcount,
          indices,
          polygons: [],
        },
      ],
    });

    const count = (layerCounts.get(polyface.layer) ?? 0) + 1;
    layerCounts.set(polyface.layer, count);
    const node: ColladaNode = {
      id: `dxf-part-${index + 1}`,
      name: `${readableLayerName(polyface.layer)} #${count}`,
      matrix: identity(),
      instanceGeometries: [{ geometryId, materialBindings: new Map([['material', materialId]]) }],
      instanceNodes: [],
      children: [],
      part: { category: info.category, partId: null, hiddenByDefault: info.hidden },
    };
    nodesById.set(node.id, node);
    roots.push(node);
  });

  return {
    asset: { author: 'CV', revision: 'DXF', unitMetres, upAxis: 'Z_UP' },
    images: new Map(),
    effects,
    materials,
    geometries,
    nodesById,
    visualScenes: new Map([['dxf-scene', roots]]),
    sceneId: 'dxf-scene',
  };
}

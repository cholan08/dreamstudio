import type { Mat4 } from '../math.js';

/** The parts of a COLLADA (.dae) file the importer uses. */
export interface ColladaDocument {
  asset: ColladaAsset;
  /** Image ID → file reference from `<init_from>`, e.g. `images\wood.jpg`. */
  images: Map<string, string>;
  effects: Map<string, ColladaEffect>;
  materials: Map<string, ColladaMaterial>;
  geometries: Map<string, ColladaGeometry>;
  /** Every node by ID: library nodes and visual-scene nodes. */
  nodesById: Map<string, ColladaNode>;
  /** Visual scene ID → its root nodes. */
  visualScenes: Map<string, ColladaNode[]>;
  /** Visual scene chosen by `<scene><instance_visual_scene>`. */
  sceneId: string | null;
}

export interface ColladaAsset {
  author: string | null;
  revision: string | null;
  /** Size of one file unit in metres (Cabinet Vision uses inches: 0.0254). */
  unitMetres: number;
  upAxis: 'X_UP' | 'Y_UP' | 'Z_UP';
}

export interface ColladaEffect {
  id: string;
  /** Diffuse colour as written in the file (sRGB), RGBA 0–1. */
  diffuseColor: [number, number, number, number] | null;
  /**
   * Emission colour (sRGB). Cabinet Vision writes the diffuse colour here, and for textured
   * materials a colour close to the picture's — used when the picture is missing.
   */
  emissionColor?: [number, number, number, number] | null;
  /** Image ID used as the diffuse texture. */
  diffuseImageId: string | null;
  /** Real-world size of one texture repeat in file units (Cabinet Vision `…-sampler-size`). */
  samplerSize: [number, number] | null;
  /** The effect declares transparency (`<transparent>` / `<transparency>`). */
  transparent: boolean;
}

export interface ColladaMaterial {
  id: string;
  name: string | null;
  effectId: string | null;
  /** Name to show instead of the texture / colour name (DXF: the layer name). */
  label?: string;
}

export interface ColladaSource {
  id: string;
  data: Float32Array;
  stride: number;
}

export interface ColladaInput {
  semantic: string;
  sourceId: string;
  offset: number;
  set: number;
}

export interface ColladaPolygon {
  /** Outer ring: `stride` indices per corner. */
  outer: Int32Array;
  /** Hole rings (`<ph><h>`). */
  holes: Int32Array[];
}

export interface ColladaPrimitive {
  kind: 'triangles' | 'polylist' | 'polygons';
  materialSymbol: string | null;
  inputs: ColladaInput[];
  /** Indices per corner: largest input offset + 1. */
  stride: number;
  /** `polylist` only: corner count of each polygon. */
  vcount: Int32Array | null;
  /** `triangles` / `polylist`: all corner indices. */
  indices: Int32Array | null;
  /** `polygons` only: one entry per polygon. */
  polygons: ColladaPolygon[];
}

export interface ColladaGeometry {
  id: string;
  name: string | null;
  sources: Map<string, ColladaSource>;
  /** `<vertices>` ID → POSITION source ID. */
  vertices: Map<string, string>;
  primitives: ColladaPrimitive[];
}

export interface ColladaInstanceGeometry {
  geometryId: string;
  /** Material symbol → material ID, from `<bind_material>`. */
  materialBindings: Map<string, string>;
}

export interface ColladaNode {
  id: string;
  name: string | null;
  /** Local transform: all `<matrix>`, `<translate>`, `<rotate>`, `<scale>` combined in order. */
  matrix: Mat4;
  instanceGeometries: ColladaInstanceGeometry[];
  /** IDs of nodes referenced with `<instance_node>`. */
  instanceNodes: string[];
  children: ColladaNode[];
  /** Category and visibility when the node name does not follow Cabinet Vision's pattern (DXF). */
  part?: { category: string; partId: string | null; hiddenByDefault: boolean };
}

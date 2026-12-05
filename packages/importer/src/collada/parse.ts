import { SaxesParser } from 'saxes';
import { fromValues, identity, multiply, rotation, scaling, translation } from '../math.js';
import type {
  ColladaDocument,
  ColladaGeometry,
  ColladaInstanceGeometry,
  ColladaMaterial,
  ColladaNode,
  ColladaPolygon,
  ColladaPrimitive,
} from './types.js';

interface EffectParam {
  surfaceImage?: string;
  samplerSurface?: string;
  float2?: [number, number];
}

interface EffectBuilder {
  id: string;
  params: Map<string, EffectParam>;
  diffuseColor: [number, number, number, number] | null;
  emissionColor: [number, number, number, number] | null;
  diffuseTexture: string | null;
  transparent: boolean;
}

const stripHash = (url: string | undefined): string => (url ?? '').replace(/^#/, '');

function parseNumbers(text: string): number[] {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).map(Number) : [];
}

const parseFloats = (text: string): Float32Array => Float32Array.from(parseNumbers(text));
const parseInts = (text: string): Int32Array => Int32Array.from(parseNumbers(text));

/**
 * Reads a COLLADA 1.4 document with a streaming (SAX) parser, so large files
 * do not need a full XML tree in memory. Only the elements the importer uses are kept.
 */
export function parseCollada(xml: string): ColladaDocument {
  const doc: ColladaDocument = {
    asset: { author: null, revision: null, unitMetres: 1, upAxis: 'Y_UP' },
    images: new Map(),
    effects: new Map(),
    materials: new Map(),
    geometries: new Map(),
    nodesById: new Map(),
    visualScenes: new Map(),
    sceneId: null,
  };

  const effectBuilders: EffectBuilder[] = [];
  const stack: string[] = [];
  let textParts: string[] | null = null;

  let library: string | null = null;
  let imageId: string | null = null;
  let effect: EffectBuilder | null = null;
  let param: { sid: string; data: EffectParam } | null = null;
  let channel: string | null = null;
  let material: ColladaMaterial | null = null;
  let geometry: ColladaGeometry | null = null;
  let source: { id: string; data: Float32Array | null; stride: number } | null = null;
  let verticesId: string | null = null;
  let primitive: ColladaPrimitive | null = null;
  let polygonWithHoles: ColladaPolygon | null = null;
  let sceneRoots: ColladaNode[] | null = null;
  let instanceGeometry: ColladaInstanceGeometry | null = null;
  const nodeStack: ColladaNode[] = [];

  const capture = () => {
    textParts = [];
  };

  const parser = new SaxesParser();

  parser.on('opentag', (tag) => {
    const name = tag.name;
    const attrs = tag.attributes as Record<string, string>;
    stack.push(name);
    const up = stack[stack.length - 2];
    const inAsset = stack[1] === 'asset';

    switch (name) {
      case 'library_images':
      case 'library_effects':
      case 'library_materials':
      case 'library_geometries':
      case 'library_nodes':
      case 'library_visual_scenes':
        library = name;
        break;

      // ---- asset ----
      case 'unit':
        if (inAsset) doc.asset.unitMetres = Number(attrs.meter) || 1;
        break;
      case 'author':
      case 'revision':
      case 'up_axis':
        if (inAsset) capture();
        break;

      // ---- images ----
      case 'image':
        if (library === 'library_images') imageId = attrs.id ?? null;
        break;
      case 'init_from':
        if ((imageId && up === 'image') || (param && up === 'surface')) capture();
        break;

      // ---- effects ----
      case 'effect':
        effect = {
          id: attrs.id ?? '',
          params: new Map(),
          diffuseColor: null,
          emissionColor: null,
          diffuseTexture: null,
          transparent: false,
        };
        break;
      case 'newparam':
        if (effect) param = { sid: attrs.sid ?? '', data: {} };
        break;
      case 'float2':
        if (param) capture();
        break;
      case 'diffuse':
      case 'ambient':
      case 'emission':
      case 'specular':
      case 'reflective':
        if (effect) channel = name;
        break;
      case 'transparent':
      case 'transparency':
        if (effect) {
          channel = name;
          effect.transparent = true;
        }
        break;
      case 'color':
        if (effect && (channel === 'diffuse' || channel === 'emission') && up === channel) {
          capture();
        }
        break;
      case 'texture':
        if (effect && channel === 'diffuse') effect.diffuseTexture = attrs.texture ?? null;
        break;

      // ---- materials ----
      case 'material':
        if (library === 'library_materials') {
          material = { id: attrs.id ?? '', name: attrs.name ?? null, effectId: null };
        }
        break;
      case 'instance_effect':
        if (material) material.effectId = stripHash(attrs.url);
        break;

      // ---- geometries ----
      case 'geometry':
        geometry = {
          id: attrs.id ?? '',
          name: attrs.name ?? null,
          sources: new Map(),
          vertices: new Map(),
          primitives: [],
        };
        break;
      case 'source':
        if (param && up === 'sampler2D') capture();
        else if (geometry && up === 'mesh') source = { id: attrs.id ?? '', data: null, stride: 1 };
        break;
      case 'float_array':
        if (source) capture();
        break;
      case 'accessor':
        if (source) source.stride = Number.parseInt(attrs.stride ?? '1', 10) || 1;
        break;
      case 'vertices':
        if (geometry) verticesId = attrs.id ?? null;
        break;
      case 'input':
        if (geometry && verticesId && up === 'vertices') {
          if (attrs.semantic === 'POSITION')
            geometry.vertices.set(verticesId, stripHash(attrs.source));
        } else if (primitive && up === primitive.kind) {
          primitive.inputs.push({
            semantic: attrs.semantic ?? '',
            sourceId: stripHash(attrs.source),
            offset: Number.parseInt(attrs.offset ?? '0', 10) || 0,
            set: Number.parseInt(attrs.set ?? '0', 10) || 0,
          });
        }
        break;
      case 'triangles':
      case 'polylist':
      case 'polygons':
        if (geometry && up === 'mesh') {
          primitive = {
            kind: name,
            materialSymbol: attrs.material ?? null,
            inputs: [],
            stride: 1,
            vcount: null,
            indices: null,
            polygons: [],
          };
        }
        break;
      case 'vcount':
      case 'p':
        if (primitive) capture();
        break;
      case 'ph':
        if (primitive) polygonWithHoles = { outer: new Int32Array(0), holes: [] };
        break;
      case 'h':
        if (polygonWithHoles) capture();
        break;

      // ---- nodes and scenes ----
      case 'visual_scene':
        sceneRoots = [];
        doc.visualScenes.set(attrs.id ?? `scene-${doc.visualScenes.size}`, sceneRoots);
        break;
      case 'node': {
        const node: ColladaNode = {
          id: attrs.id ?? '',
          name: attrs.name ?? null,
          matrix: identity(),
          instanceGeometries: [],
          instanceNodes: [],
          children: [],
        };
        const parentNode = nodeStack[nodeStack.length - 1];
        if (parentNode) parentNode.children.push(node);
        else if (sceneRoots && library === 'library_visual_scenes') sceneRoots.push(node);
        if (node.id) doc.nodesById.set(node.id, node);
        nodeStack.push(node);
        break;
      }
      case 'matrix':
      case 'translate':
      case 'rotate':
      case 'scale':
        if (nodeStack.length > 0 && up === 'node') capture();
        break;
      case 'instance_geometry':
        if (nodeStack.length > 0) {
          instanceGeometry = { geometryId: stripHash(attrs.url), materialBindings: new Map() };
        }
        break;
      case 'instance_material':
        if (instanceGeometry) {
          instanceGeometry.materialBindings.set(attrs.symbol ?? '', stripHash(attrs.target));
        }
        break;
      case 'instance_node':
        nodeStack[nodeStack.length - 1]?.instanceNodes.push(stripHash(attrs.url));
        break;
      case 'instance_visual_scene':
        if (up === 'scene') doc.sceneId = stripHash(attrs.url);
        break;
    }
  });

  parser.on('text', (text) => {
    textParts?.push(text);
  });

  parser.on('closetag', (tag) => {
    const name = tag.name;
    const up = stack[stack.length - 2];
    const text = textParts ? textParts.join('') : null;
    textParts = null;

    switch (name) {
      case 'library_images':
      case 'library_effects':
      case 'library_materials':
      case 'library_geometries':
      case 'library_nodes':
      case 'library_visual_scenes':
        library = null;
        break;

      case 'author':
        if (text !== null) doc.asset.author = text.trim() || null;
        break;
      case 'revision':
        if (text !== null) doc.asset.revision = text.trim() || null;
        break;
      case 'up_axis': {
        const axis = text?.trim();
        if (axis === 'X_UP' || axis === 'Y_UP' || axis === 'Z_UP') doc.asset.upAxis = axis;
        break;
      }

      case 'init_from':
        if (text === null) break;
        if (imageId && up === 'image') doc.images.set(imageId, text.trim());
        else if (param && up === 'surface') param.data.surfaceImage = text.trim();
        break;
      case 'image':
        imageId = null;
        break;

      case 'float2':
        if (param && text !== null) {
          const [s = 0, t = 0] = parseNumbers(text);
          param.data.float2 = [s, t];
        }
        break;
      case 'newparam':
        if (effect && param) effect.params.set(param.sid, param.data);
        param = null;
        break;
      case 'diffuse':
      case 'ambient':
      case 'emission':
      case 'specular':
      case 'reflective':
      case 'transparent':
      case 'transparency':
        channel = null;
        break;
      case 'color':
        if (effect && text !== null && (channel === 'diffuse' || channel === 'emission')) {
          const [r = 1, g = 1, b = 1, a = 1] = parseNumbers(text);
          if (channel === 'diffuse') effect.diffuseColor = [r, g, b, a];
          else effect.emissionColor = [r, g, b, a];
        }
        break;
      case 'effect':
        if (effect) effectBuilders.push(effect);
        effect = null;
        break;

      case 'material':
        if (material) doc.materials.set(material.id, material);
        material = null;
        break;

      case 'source':
        if (param && up === 'sampler2D') {
          if (text !== null) param.data.samplerSurface = text.trim();
        } else if (geometry && source && up === 'mesh') {
          if (source.data) {
            geometry.sources.set(source.id, {
              id: source.id,
              data: source.data,
              stride: source.stride,
            });
          }
          source = null;
        }
        break;
      case 'float_array':
        if (source && text !== null) source.data = parseFloats(text);
        break;
      case 'vertices':
        verticesId = null;
        break;
      case 'vcount':
        if (primitive && text !== null) primitive.vcount = parseInts(text);
        break;
      case 'p':
        if (text === null) break;
        if (polygonWithHoles && up === 'ph') {
          polygonWithHoles.outer = parseInts(text);
        } else if (primitive) {
          const indices = parseInts(text);
          if (primitive.kind === 'polygons') {
            primitive.polygons.push({ outer: indices, holes: [] });
          } else if (primitive.indices) {
            const joined = new Int32Array(primitive.indices.length + indices.length);
            joined.set(primitive.indices);
            joined.set(indices, primitive.indices.length);
            primitive.indices = joined;
          } else {
            primitive.indices = indices;
          }
        }
        break;
      case 'h':
        if (polygonWithHoles && text !== null) polygonWithHoles.holes.push(parseInts(text));
        break;
      case 'ph':
        if (primitive && polygonWithHoles) primitive.polygons.push(polygonWithHoles);
        polygonWithHoles = null;
        break;
      case 'triangles':
      case 'polylist':
      case 'polygons':
        if (geometry && primitive) {
          primitive.stride = Math.max(0, ...primitive.inputs.map((input) => input.offset)) + 1;
          geometry.primitives.push(primitive);
        }
        primitive = null;
        break;
      case 'geometry':
        if (geometry) doc.geometries.set(geometry.id, geometry);
        geometry = null;
        break;

      case 'matrix':
      case 'translate':
      case 'rotate':
      case 'scale': {
        const node = nodeStack[nodeStack.length - 1];
        if (!node || text === null) break;
        const v = parseNumbers(text);
        const transform =
          name === 'matrix'
            ? fromValues(v)
            : name === 'translate'
              ? translation(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0)
              : name === 'rotate'
                ? rotation(v[0] ?? 0, v[1] ?? 0, v[2] ?? 1, v[3] ?? 0)
                : scaling(v[0] ?? 1, v[1] ?? 1, v[2] ?? 1);
        node.matrix = multiply(node.matrix, transform);
        break;
      }
      case 'instance_geometry':
        if (instanceGeometry)
          nodeStack[nodeStack.length - 1]?.instanceGeometries.push(instanceGeometry);
        instanceGeometry = null;
        break;
      case 'node':
        nodeStack.pop();
        break;
      case 'visual_scene':
        sceneRoots = null;
        break;
    }

    stack.pop();
  });

  parser.write(xml).close();

  // Resolve each effect's texture chain: sampler → surface → image.
  for (const builder of effectBuilders) {
    let diffuseImageId: string | null = null;
    let samplerSize: [number, number] | null = null;
    if (builder.diffuseTexture) {
      const sampler = builder.params.get(builder.diffuseTexture);
      const surface = sampler?.samplerSurface
        ? builder.params.get(sampler.samplerSurface)
        : undefined;
      diffuseImageId =
        surface?.surfaceImage ??
        (doc.images.has(builder.diffuseTexture) ? builder.diffuseTexture : null);
      samplerSize = builder.params.get(`${builder.diffuseTexture}-size`)?.float2 ?? null;
    }
    doc.effects.set(builder.id, {
      id: builder.id,
      diffuseColor: builder.diffuseColor,
      emissionColor: builder.emissionColor,
      diffuseImageId,
      samplerSize,
      transparent: builder.transparent,
    });
  }

  return doc;
}

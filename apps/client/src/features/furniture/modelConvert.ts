import { unzipSync } from 'fflate';
import {
  Box3,
  LoadingManager,
  Mesh,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Line,
  type Material,
  type Object3D,
  type Points,
} from 'three';
import type { ModelCategory } from '@dreamstudio/shared';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toLitMaterial } from './litMaterials';

/**
 * Brings a 3D model file into our library format (GLB, metres) in the browser:
 * 3D Warehouse downloads (COLLADA .dae, usually zipped with its textures), glTF / GLB, OBJ
 * (with .mtl and pictures) and FBX. Also makes a preview picture.
 */

export const MODEL_FILE_TYPES =
  '.glb,.gltf,.dae,.zip,.kmz,.obj,.mtl,.fbx,.bin,.jpg,.jpeg,.png,.webp,.bmp,.tga';

const MODEL = /\.(glb|gltf|dae|obj|fbx)$/i;

export interface ConvertedModel {
  glb: File;
  thumbnail: File | null;
  /** Size after conversion (x width, y height, z depth), metres. */
  sizeM: [number, number, number];
  /** Suggested name, from the file name. */
  name: string;
  /** Format read, e.g. "COLLADA". */
  format: string;
  warnings: string[];
}

const baseName = (path: string) => path.replace(/\\/g, '/').split('/').pop() ?? path;

/** A likely library category from a model's name ("Oak dining table" → TABLE). */
export function guessCategory(name: string): ModelCategory {
  const text = name.toLowerCase();
  const rules: [RegExp, ModelCategory][] = [
    [/table|desk|console/, 'TABLE'],
    [/chair|stool|sofa|couch|seat|bench|armchair|ottoman/, 'SEATING'],
    [/\bbed\b|mattress|headboard/, 'BED'],
    [/lamp|light|pendant|chandelier|sconce/, 'LIGHTING'],
    [/plant|tree|flower|cactus|fern|pot plant/, 'PLANT'],
    [
      /fridge|refrigerator|oven|microwave|dishwasher|hob|cooker|washing|hood|chimney|tv|television/,
      'APPLIANCE',
    ],
    [/shelf|shelves|cabinet|wardrobe|cupboard|drawer|bookcase|sideboard/, 'STORAGE'],
    [/cup|mug|plate|pan|kettle|bowl|glass|bottle|jar|knife/, 'KITCHENWARE'],
    [/vase|frame|book|clock|mirror|rug|carpet|cushion|curtain|decor|sculpture/, 'DECOR'],
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] ?? 'OTHER';
}

/** Readable name from a file name: "Modern_Chair-01.dae" → "Modern Chair 01". */
export function nameFromFile(fileName: string): string {
  const name = baseName(fileName)
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return name ? name[0]!.toUpperCase() + name.slice(1) : 'Model';
}

/** Unpacks ZIP / KMZ files; other files stay as they are. Paths keep their folders. */
async function expand(files: File[]): Promise<Map<string, Blob>> {
  const result = new Map<string, Blob>();
  for (const file of files) {
    if (/\.(zip|kmz)$/i.test(file.name)) {
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
      for (const [path, data] of Object.entries(entries)) {
        if (path.endsWith('/')) continue;
        result.set(path, new Blob([data as Uint8Array<ArrayBuffer>]));
      }
    } else {
      result.set(
        (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
        file,
      );
    }
  }
  return result;
}

/** Models without normals: edges sharper than this stay sharp, gentler curves are smoothed. */
const CREASE_ANGLE = (30 * Math.PI) / 180;

/**
 * Makes a loaded model look like our library models in the room:
 * - every part gets a material that reacts to the room's light, with the file's shine
 *   (`toLitMaterial`; old-style materials were saved fully matte, "unlit" ones as stickers);
 * - parts without normals are smoothed (else curves show flat facets);
 * - drawn edge lines (SketchUp exports them) are left out: real furniture has no outlines.
 * Materials and geometry shared between parts stay shared.
 */
export function prepareForRooms(root: Object3D): void {
  const materials = new Map<Material, Material>();
  const geometries = new Map<BufferGeometry, BufferGeometry>();
  const lines: Object3D[] = [];
  const lit = (material: Material) => {
    let next = materials.get(material);
    if (!next) {
      next = toLitMaterial(material);
      materials.set(material, next);
    }
    return next;
  };
  root.traverse((object) => {
    if ((object as Line).isLine || (object as Points).isPoints) {
      lines.push(object);
      return;
    }
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry.attributes.normal) {
      let smooth = geometries.get(mesh.geometry);
      if (!smooth) {
        smooth = toCreasedNormals(mesh.geometry, CREASE_ANGLE);
        geometries.set(mesh.geometry, smooth);
      }
      mesh.geometry = smooth;
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(lit) : lit(mesh.material);
  });
  for (const line of lines) line.removeFromParent();
}

/** Suggested size correction when a model clearly is not in metres. */
export function suggestedScale(maxSideM: number): number {
  if (maxSideM > 60) return 0.01; // centimetres
  if (maxSideM > 12) return 0.0254; // inches
  return 1;
}

/** Reads the chosen files (or one ZIP) and returns the model in our GLB format. */
export async function convertModel(files: File[]): Promise<ConvertedModel> {
  const all = await expand(files);
  const modelPath = [...all.keys()]
    .filter((path) => MODEL.test(path))
    // Prefer the formats that carry the most (glTF, then COLLADA, FBX, OBJ).
    .sort((a, b) => rank(a) - rank(b))[0];
  if (!modelPath) {
    throw new Error(
      'No 3D model found. Choose a .dae (COLLADA, e.g. from 3D Warehouse), .glb / .gltf, .obj or .fbx file — or a ZIP with one inside.',
    );
  }

  // Every file the model refers to (textures, .bin, .mtl) is served from memory by name.
  const urls = new Map<string, string>();
  for (const [path, blob] of all) {
    const url = URL.createObjectURL(blob);
    urls.set(path.toLowerCase(), url);
    urls.set(baseName(path).toLowerCase(), url);
  }
  const manager = new LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith('blob:') || url.startsWith('data:')) return url;
    let clean = url;
    try {
      clean = decodeURIComponent(url);
    } catch {
      // keep as is
    }
    clean = clean.replace(/\\/g, '/');
    return urls.get(clean.toLowerCase()) ?? urls.get(baseName(clean).toLowerCase()) ?? url;
  });

  const warnings: string[] = [];
  // Pictures load after the model is read: wait for them before writing the GLB.
  let pending = 0;
  const missing: string[] = [];
  manager.itemStart = ((original) => (url: string) => {
    pending++;
    original.call(manager, url);
  })(manager.itemStart);
  manager.itemEnd = ((original) => (url: string) => {
    pending--;
    original.call(manager, url);
  })(manager.itemEnd);
  manager.onError = (url) => missing.push(baseName(url));
  const settled = async () => {
    const started = performance.now();
    while (pending > 0 && performance.now() - started < 20_000) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };

  try {
    const { root, format } = await load(modelPath, all.get(modelPath)!, all, manager);
    await settled();
    if (missing.length > 0) {
      warnings.push(
        `${missing.length} picture(s) were not found (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ', …' : ''}). Include the whole download (ZIP) to keep them.`,
      );
    }
    prepareForRooms(root);
    root.updateMatrixWorld(true);
    let box = new Box3().setFromObject(root);
    if (box.isEmpty()) throw new Error('The model is empty (no visible parts).');

    let size = box.getSize(new Vector3());
    const scale = suggestedScale(Math.max(size.x, size.y, size.z));
    if (scale !== 1) {
      root.scale.multiplyScalar(scale);
      root.updateMatrixWorld(true);
      box = new Box3().setFromObject(root);
      size = box.getSize(new Vector3());
      warnings.push(
        `The model was not in metres; it was scaled by ${scale} to ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m. Check the size before saving.`,
      );
    }

    const glbData = (await new GLTFExporter().parseAsync(root, {
      binary: true,
      onlyVisible: true,
      embedImages: true,
    })) as ArrayBuffer;
    // A download's ZIP carries the model's real name ("Oak_Dining_Table.zip" holding "table.dae").
    const zip = files.find((file) => /\.(zip|kmz)$/i.test(file.name));
    const name = nameFromFile(zip?.name ?? modelPath);
    return {
      glb: new File([glbData], `${name.replace(/\s+/g, '-').toLowerCase() || 'model'}.glb`, {
        type: 'model/gltf-binary',
      }),
      thumbnail: await renderThumbnail(root).catch(() => null),
      sizeM: [size.x, size.y, size.z],
      name,
      format,
      warnings,
    };
  } finally {
    for (const url of new Set(urls.values())) URL.revokeObjectURL(url);
  }
}

const rank = (path: string) => {
  const order = ['.glb', '.gltf', '.dae', '.fbx', '.obj'];
  const index = order.findIndex((extension) => path.toLowerCase().endsWith(extension));
  return index < 0 ? 99 : index;
};

async function load(
  path: string,
  blob: Blob,
  all: Map<string, Blob>,
  manager: LoadingManager,
): Promise<{ root: Object3D; format: string }> {
  const lower = path.toLowerCase();
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';

  if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
    const loader = new GLTFLoader(manager);
    loader.setMeshoptDecoder(MeshoptDecoder);
    // Relative files (.bin, pictures) are found through the manager's URL list.
    const gltf = await loader.parseAsync(
      lower.endsWith('.glb') ? await blob.arrayBuffer() : await blob.text(),
      folder,
    );
    return { root: gltf.scene, format: 'glTF' };
  }
  if (lower.endsWith('.dae')) {
    // COLLADA gives its unit and up direction; the loader turns it into metres, Y up.
    const text = await blob.text();
    const collada = new ColladaLoader(manager).parse(text, folder);
    if (!collada) throw new Error('The COLLADA file could not be read.');
    return { root: collada.scene, format: 'COLLADA' };
  }
  if (lower.endsWith('.fbx')) {
    const fbx = new FBXLoader(manager).parse(await blob.arrayBuffer(), folder);
    return { root: fbx, format: 'FBX' };
  }
  // OBJ, with its materials file if there is one.
  const loader = new OBJLoader(manager);
  const mtlPath = [...all.keys()].find((name) => name.toLowerCase().endsWith('.mtl'));
  if (mtlPath) {
    const materials = new MTLLoader(manager).parse(await all.get(mtlPath)!.text(), folder);
    materials.preload();
    loader.setMaterials(materials);
  }
  return { root: loader.parse(await blob.text()), format: 'OBJ' };
}

/** A 256 × 256 preview picture of the model, lit like a studio. */
async function renderThumbnail(root: Object3D): Promise<File | null> {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  try {
    renderer.setSize(size, size, false);
    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environment;
    const copy = root.clone(true);
    scene.add(copy);
    copy.traverse((child) => {
      if ((child as Mesh).isMesh) (child as Mesh).frustumCulled = false;
    });
    const box = new Box3().setFromObject(copy);
    const center = box.getCenter(new Vector3());
    const radius = box.getSize(new Vector3()).length() / 2 || 1;
    const camera = new PerspectiveCamera(35, 1, radius / 100, radius * 100);
    const distance = radius / Math.sin((35 * Math.PI) / 360);
    camera.position
      .copy(center)
      .add(new Vector3(0.9, 0.6, 1.2).normalize().multiplyScalar(distance));
    camera.lookAt(center);
    renderer.render(scene, camera);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    environment.dispose();
    pmrem.dispose();
    return blob ? new File([blob], 'thumbnail.png', { type: 'image/png' }) : null;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

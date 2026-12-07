import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
  type Mesh,
} from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import type { WindowItem } from '@dreamstudio/shared';
import { addWorldUvs, type PartIndex } from './sceneModel';

const DEG = Math.PI / 180;
/** The cutting box goes this much further than the wall is thick, so it cuts clean through. */
const EXTRA_DEPTH_M = 0.3;

const evaluator = new Evaluator();
evaluator.attributes = ['position', 'uv', 'normal'];
evaluator.useGroups = false;

/**
 * The imported geometry is compressed (16-bit positions, 8-bit normals); the cutter needs
 * plain numbers. Reads every value through the attribute (which undoes the compression).
 */
function toFloatGeometry(source: BufferGeometry): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const attribute = source.getAttribute(name);
    if (!attribute) continue;
    const size = attribute.itemSize;
    const values = new Float32Array(attribute.count * size);
    for (let i = 0; i < attribute.count; i++) {
      values[i * size] = attribute.getX(i);
      if (size > 1) values[i * size + 1] = attribute.getY(i);
      if (size > 2) values[i * size + 2] = attribute.getZ(i);
    }
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  }
  // Every brush needs the same attributes as the cutting box.
  if (!geometry.getAttribute('uv')) {
    geometry.setAttribute(
      'uv',
      new Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2),
    );
  }
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  if (source.index) geometry.setIndex(source.index.clone());
  return geometry;
}

/** World matrix of the opening box of a window (centred in the wall, through its thickness). */
export function openingMatrix(window: WindowItem): Matrix4 {
  return new Matrix4().compose(
    new Vector3(...window.position),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), window.rotationYDeg * DEG),
    new Vector3(1, 1, 1),
  );
}

/** Box (world) around a window's opening, for finding the walls it touches. */
export function openingBounds(window: WindowItem): Box3 {
  const box = new Box3(
    new Vector3(-window.widthM / 2, -window.heightM / 2, -(window.depthM + EXTRA_DEPTH_M) / 2),
    new Vector3(window.widthM / 2, window.heightM / 2, (window.depthM + EXTRA_DEPTH_M) / 2),
  );
  return box.applyMatrix4(openingMatrix(window));
}

const isWallCategory = (category: string) => category === 'WALL';

/**
 * Cuts every window's opening out of the walls it overlaps. Walls without windows get their
 * original geometry back. The original stays on `mesh.userData.originalGeometry` (the loaded
 * model is cached and shared, so changes must be undone when the editor closes).
 */
export function applyWallCuts(index: PartIndex, windows: WindowItem[]): void {
  const openings = windows.map((window) => ({ window, bounds: openingBounds(window) }));
  const meshBox = new Box3();

  for (const entry of index.parts.values()) {
    if (!isWallCategory(entry.info.category)) continue;
    for (const mesh of entry.meshes) {
      const original = (mesh.userData.originalGeometry ??= mesh.geometry) as BufferGeometry;
      mesh.updateWorldMatrix(true, false);
      if (!original.boundingBox) original.computeBoundingBox();
      meshBox.copy(original.boundingBox!).applyMatrix4(mesh.matrixWorld);
      const touching = openings.filter(({ bounds }) => bounds.intersectsBox(meshBox));

      // Free the previous cut (never the original).
      if (mesh.geometry !== original) mesh.geometry.dispose();
      if (touching.length === 0) {
        mesh.geometry = original;
        continue;
      }
      mesh.geometry = cutWall(
        mesh,
        original,
        touching.map(({ window }) => window),
      );
    }
  }
}

function cutWall(mesh: Mesh, original: BufferGeometry, windows: WindowItem[]): BufferGeometry {
  let result = new Brush(toFloatGeometry(original));
  result.matrixWorld.copy(mesh.matrixWorld);
  result.matrixWorld.decompose(result.position, result.quaternion, result.scale);
  result.updateMatrixWorld();

  for (const window of windows) {
    const cutter = new Brush(
      new BoxGeometry(window.widthM, window.heightM, window.depthM + EXTRA_DEPTH_M),
    );
    openingMatrix(window).decompose(cutter.position, cutter.quaternion, cutter.scale);
    cutter.updateMatrixWorld();
    const next = evaluator.evaluate(result, cutter, SUBTRACTION);
    result.geometry.dispose();
    cutter.geometry.dispose();
    result = next;
  }

  const geometry = result.geometry;
  // Library materials use texture coordinates in metres (UV set 1), like every other part.
  addWorldUvs({ geometry, matrixWorld: mesh.matrixWorld });
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Puts every wall back as it was imported (when the editor closes). */
export function restoreWalls(index: PartIndex): void {
  for (const entry of index.parts.values()) {
    for (const mesh of entry.meshes) {
      const original = mesh.userData.originalGeometry as BufferGeometry | undefined;
      if (original && mesh.geometry !== original) {
        mesh.geometry.dispose();
        mesh.geometry = original;
      }
    }
  }
}

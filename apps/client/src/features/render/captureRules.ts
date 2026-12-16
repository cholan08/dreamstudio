import { Box3, Raycaster, Vector3, type Mesh, type Object3D } from 'three';
import type { ImportedPartInfo } from '@dreamstudio/shared';
import { isVisibleInScene } from '../editor/sceneModel';

/*
 * Rules of the live view that the path tracer must follow too, so a photoreal image shows the
 * room as the designer sees it. Each applies while the tracer captures the scene and returns its
 * undo; nothing changes in the live view.
 */

/** Is `object` inside a light fixture (its group has `userData.itemRef.kind === 'light'`)? */
function inLightFixture(object: Object3D): boolean {
  for (let current: Object3D | null = object; current; current = current.parent) {
    const ref = (current.userData as { itemRef?: { kind?: string } }).itemRef;
    if (ref?.kind === 'light') return true;
  }
  return false;
}

/**
 * Fixtures never block light in the live view (they cast no shadows), but the tracer blocks light
 * physically, and most fixtures hold their light inside their own parts: a pendant's light sits in
 * its bulb or globe, a lamp's in its shade. Those lights came out dark. Shadow rays now pass
 * through fixture parts (`visibleToShadowRays`, read by three-gpu-pathtracer); the camera still
 * sees them.
 */
export function letFixturesPassLight(root: Object3D): () => void {
  const changed: Mesh[] = [];
  root.traverse((object) => {
    const mesh = object as Mesh & { visibleToShadowRays?: boolean };
    if (!mesh.isMesh || mesh.visibleToShadowRays === false || !inLightFixture(mesh)) return;
    mesh.visibleToShadowRays = false;
    changed.push(mesh);
  });
  return () => {
    for (const mesh of changed) {
      delete (mesh as { visibleToShadowRays?: boolean }).visibleToShadowRays;
    }
  };
}

/** Name of the view-outside sphere (`OutsideBackdrop` in RoomAdditions.tsx). */
export const OUTSIDE_VIEW_NAME = 'outside-view';

const UP = new Vector3(0, 1, 0);

/**
 * Is the camera indoors: inside the box of the visible walls, with something visible above it
 * (a ceiling)? Then the room hides the view outside except through its openings.
 */
export function cameraIsIndoors(root: Object3D, position: Vector3): boolean {
  const walls = new Box3();
  root.traverse((object) => {
    const info = object.userData as Partial<ImportedPartInfo>;
    if (info.kind === 'part' && info.category === 'WALL' && isVisibleInScene(object)) {
      walls.union(new Box3().setFromObject(object));
    }
  });
  if (walls.isEmpty() || !walls.containsPoint(position)) return false;
  const hits = new Raycaster(position, UP).intersectObject(root, true);
  return hits.some(
    (hit) =>
      (hit.object as Mesh).isMesh &&
      hit.object.name !== OUTSIDE_VIEW_NAME &&
      !hit.object.userData.liveOnly &&
      isVisibleInScene(hit.object),
  );
}

/**
 * The view outside is a big glowing sphere around the room. The live view draws it only through
 * window openings; the tracer sees all of it. From inside a room with a ceiling that is the same
 * (only openings show it, and daylight comes in through them). From anywhere else — Orbit views,
 * rooms without a ceiling — the whole background became the outside picture, so it is hidden.
 */
export function hideOutsideViewWhenOutdoors(root: Object3D, position: Vector3): () => void {
  const spheres: Object3D[] = [];
  root.traverse((object) => {
    if (object.name === OUTSIDE_VIEW_NAME && object.visible) spheres.push(object);
  });
  if (spheres.length === 0 || cameraIsIndoors(root, position)) return () => {};
  for (const sphere of spheres) sphere.visible = false;
  return () => {
    for (const sphere of spheres) sphere.visible = true;
  };
}

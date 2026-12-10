import { OrbitControls } from '@react-three/drei';
import { Canvas, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, type ComponentRef } from 'react';
import {
  Raycaster,
  Sphere,
  Vector2,
  Vector3,
  type Box3,
  type Group,
  type Intersection,
  type PerspectiveCamera,
  type Ray,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CategoryVisibility } from '../viewer/categories';
import { setCameraReader, setSceneReader, setZoomer } from './cameraBridge';
import { ceilingForRoom } from './ceilings';
import { Doors } from './Doors';
import { setDropHandler, type DragPayload } from './dragPayload';
import { useEditorStore, type Placing } from './editorStore';
import { placementPoint, WALL_GAP_M } from './furniture';
import { isBusyDragging } from './interaction';
import { ItemMover, itemRefOf } from './ItemMover';
import { useLoadProgress } from './loadProgress';
import { PlacedFurniture } from './PlacedFurniture';
import { RoomAdditions } from './RoomAdditions';
import { setRoomLightBox, wallLightBox } from './roomLightMask';
import { SceneLights } from './SceneLights';
import {
  applyMaterials,
  buildPartIndex,
  floorTop,
  isVisibleInScene,
  modelInfoFromIndex,
  partKeyOf,
  roomInterior,
  type PartIndex,
} from './sceneModel';
import { lightTemplate, makeLight, mountHeightAt } from './lightFixtures';
import { makeWallPanel } from './wallPanels';
import { WalkControls } from './WalkControls';
import { DEFAULT_WALL_M, makeWindow } from './windows';

interface EditorCanvasProps {
  url: string;
  visibility: CategoryVisibility;
  /** Changing it puts the camera back to its start position. */
  resetToken: number;
}

/**
 * The 3D editor view: the model with the chosen materials, lights, furniture, ceilings and
 * windows. Click to select; Ctrl+click selects the whole cabinet; while placing, click where
 * the new item goes. Library items can also be dragged in from the drawer.
 */
export function EditorCanvas({ url, visibility, resetToken }: EditorCanvasProps) {
  const clearSelection = useEditorStore((state) => state.clearSelection);
  // Paused while a photoreal image renders, so the graphics chip works on that alone.
  const rendering = useEditorStore((state) => state.rendering);
  return (
    <div className="relative h-full w-full">
      <Canvas
        frameloop={rendering ? 'never' : 'always'}
        // Stencil: the view outside shows only through windows (RoomAdditions).
        gl={{ stencil: true }}
        shadows="percentage"
        camera={{ position: [6, 5, 6], fov: 50, near: 0.05, far: 500 }}
        onPointerMissed={(event) => {
          if (event.type === 'click' && !isBusyDragging()) clearSelection();
        }}
      >
        <Suspense fallback={<LoadingSignal />}>
          <EditableModel url={url} visibility={visibility} resetToken={resetToken} />
        </Suspense>
        <SceneBridge />
      </Canvas>
      <LoadingModel />
    </div>
  );
}

/**
 * Inside the canvas while the model loads: only tells the overlay below. (Drawing the overlay
 * here, as drei <Html> in the Suspense fallback, logged a "removeChild" browser error on every
 * project load when the fallback was removed mid-render.)
 */
function LoadingSignal() {
  const setLoading = useLoadProgress((state) => state.setLoading);
  useEffect(() => {
    setLoading(true);
    return () => setLoading(false);
  }, [setLoading]);
  return null;
}

/** "Loading the 3D model… 45 %" with a bar over the 3D view, while the file downloads. */
function LoadingModel() {
  const loading = useLoadProgress((state) => state.loading);
  const fraction = useLoadProgress((state) => state.fraction);
  if (!loading) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div
        role="status"
        className="w-64 rounded-xl border border-neutral-200 bg-white/95 p-4 text-center shadow-pop"
      >
        <p className="text-sm font-medium whitespace-nowrap text-neutral-900">
          Loading the 3D model{fraction !== null ? ` · ${Math.round(fraction * 100)}%` : '…'}
        </p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-200">
          <div
            className={
              fraction === null
                ? 'h-full w-1/3 animate-pulse rounded-full bg-accent'
                : 'h-full rounded-full bg-accent transition-[width]'
            }
            style={fraction === null ? undefined : { width: `${Math.max(4, fraction * 100)}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-neutral-500">Big designs take a few seconds.</p>
      </div>
    </div>
  );
}

const raycaster = new Raycaster();
const pointer = new Vector2();

function EditableModel({ url, visibility, resetToken }: EditorCanvasProps) {
  const setProgress = useLoadProgress((state) => state.set);
  // The importer writes meshopt-compressed geometry; progress shows while it downloads.
  const gltf = useLoader(
    GLTFLoader,
    url,
    (loader) => {
      loader.setMeshoptDecoder(MeshoptDecoder);
    },
    (event) => {
      if (event.total > 0) setProgress(event.loaded / event.total);
    },
  );
  useEffect(() => setProgress(null), [setProgress]);
  const scene = gltf.scene;
  const index = useMemo(() => buildPartIndex(scene), [scene]);
  const assignments = useEditorStore((state) => state.assignments);
  const selected = useEditorStore((state) => state.selected);
  const selectedItem = useEditorStore((state) => state.selectedItem);
  const mode = useEditorStore((state) => state.mode);
  const setModel = useEditorStore((state) => state.setModel);
  const library = useEditorStore((state) => state.library);
  const aliases = useEditorStore((state) => state.aliases);
  const placing = useEditorStore((state) => state.placing);
  const rendering = useEditorStore((state) => state.rendering);
  const presenting = useEditorStore((state) => state.presenting);
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const pickRoot = useRef<Group>(null);
  const floorY = useMemo(() => floorTop(index), [index]);
  const ceilingY = useMemo(() => modelCeilingY(index), [index]);
  const ceilingShown = visibility.CEIL ?? mode === 'walk';

  // Crosshair while something waits to be placed.
  useEffect(() => {
    gl.domElement.style.cursor = placing ? 'crosshair' : '';
    return () => {
      gl.domElement.style.cursor = '';
    };
  }, [gl, placing]);

  useEffect(() => {
    setModel(modelInfoFromIndex(index));
    return () => setModel(null);
  }, [index, setModel]);

  // Lights stay inside the walls (they cast no shadows in this view).
  useEffect(() => {
    setRoomLightBox(wallLightBox([...index.parts.values()].map((entry) => entry.info)));
    return () => setRoomLightBox(null);
  }, [index]);

  useEffect(() => {
    for (const entry of index.parts.values()) {
      entry.object.visible = visibility[entry.info.category] ?? !entry.info.hiddenByDefault;
    }
  }, [index, visibility]);

  useEffect(() => {
    applyMaterials(index, assignments, new Set(selected), { library, aliases });
  }, [index, assignments, selected, library, aliases]);

  /** Visible parts of the unit (cabinet) a part belongs to; just the part when it has none. */
  const unitKeys = (key: string): string[] => {
    const unitId = index.parts.get(key)?.info.unitId;
    const unit = unitId ? index.units.get(unitId) : undefined;
    if (!unit) return [key];
    return unit.partKeys.filter((partKey) => {
      const info = index.parts.get(partKey)?.info;
      return info && (visibility[info.category] ?? !info.hiddenByDefault);
    });
  };

  // Drops from the library drawer, and the shared "place here" logic.
  useEffect(() => {
    const pick = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      pointer.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hits = pickRoot.current ? raycaster.intersectObject(pickRoot.current, true) : [];
      return { hit: hits.find((item) => isVisibleInScene(item.object)), ray: raycaster.ray };
    };
    return setDropHandler((payload: DragPayload, clientX, clientY) => {
      const store = useEditorStore.getState();
      const { hit, ray } = pick(clientX, clientY);
      if (payload.kind === 'model') {
        placeAt(index, { kind: 'object', modelId: payload.id }, hit, ray);
      } else if (
        payload.kind === 'ceiling' ||
        payload.kind === 'window' ||
        payload.kind === 'panel' ||
        payload.kind === 'light'
      ) {
        placeAt(index, payload, hit, ray);
      } else {
        const key = hit ? partKeyOf(hit.object) : null;
        if (!key) return;
        const assignment =
          payload.kind === 'material'
            ? ({ type: 'library', materialId: payload.id } as const)
            : payload.kind === 'source'
              ? ({ type: 'source', materialId: payload.id } as const)
              : ({ type: 'color', color: payload.color, finish: payload.finish } as const);
        // Dropped on the selection: the whole selection gets it.
        const keys = store.selected.includes(key) ? store.selected : [key];
        store.assign(keys, assignment);
        if (!store.selected.includes(key)) store.select([key]);
      }
    });
  }, [gl, camera, index]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > 4 || isBusyDragging()) return; // a drag, not a click
    const store = useEditorStore.getState();
    const hit = event.intersections.find(
      (intersection) =>
        isVisibleInScene(intersection.object) &&
        // While placing, lights in the way do not count (a pendant over the table…).
        !(store.placing && itemRefOf(intersection.object)?.kind === 'light'),
    );

    if (store.placing) {
      placeAt(index, store.placing, hit, event.ray);
      return;
    }
    const item = hit ? itemRefOf(hit.object) : null;
    if (item) {
      store.selectItem(item);
      return;
    }
    const key = hit ? partKeyOf(hit.object) : null;
    if (!key) {
      store.clearSelection();
      return;
    }
    const { shiftKey, ctrlKey, metaKey } = event.nativeEvent;
    if (ctrlKey || metaKey) {
      const keys = unitKeys(key);
      if (shiftKey) store.toggleSelect(keys);
      else store.select(keys);
    } else if (shiftKey) store.toggleSelect(key);
    else store.select([key]);
  };

  // Double-click a door to open or close it.
  const handleDoubleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    const hit = event.intersections.find((intersection) => isVisibleInScene(intersection.object));
    const key = hit ? partKeyOf(hit.object) : null;
    const doorId = key ? index.parts.get(key)?.info.doorId : null;
    if (doorId) useEditorStore.getState().setDoorsOpen([doorId]);
  };

  return (
    <>
      <group ref={pickRoot} onClick={handleClick} onDoubleClick={handleDoubleClick}>
        <primitive object={scene} />
        <PlacedFurniture />
        <RoomAdditions index={index} ceilingShown={ceilingShown} ceilingY={ceilingY} />
        {/* While placing: an invisible floor catches clicks beside the room's own floor. */}
        {placing && (
          <mesh visible={false} position-y={floorY} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[1000, 1000]} />
          </mesh>
        )}
      </group>
      <SceneLights bounds={index.bounds} ceilingY={ceilingY} />
      <Doors index={index} />
      {selectedItem && !rendering && !presenting && <ItemMover item={selectedItem} />}
      {mode === 'orbit' ? (
        <OrbitRig bounds={index.bounds} resetToken={resetToken} />
      ) : (
        <WalkControls bounds={index.bounds} resetToken={resetToken} />
      )}
    </>
  );
}

/** Underside of the room's ceiling (or the top of the room). */
function modelCeilingY(index: PartIndex): number {
  let ceilingY = Infinity;
  for (const entry of index.parts.values()) {
    if (entry.info.category === 'CEIL') ceilingY = Math.min(ceilingY, entry.info.boundsMin[1]);
  }
  return Number.isFinite(ceilingY) ? ceilingY : index.bounds.max.y;
}

/** Puts the waiting model, ceiling or window where the designer clicked (or dropped). */
function placeAt(
  index: PartIndex,
  placing: Placing,
  hit: Intersection | undefined,
  ray: Ray,
): void {
  const store = useEditorStore.getState();
  const floorY = floorTop(index);
  const { min, max } = index.bounds;
  const roomMin: [number, number, number] = [min.x, min.y, min.z];
  const roomMax: [number, number, number] = [max.x, max.y, max.z];

  /**
   * Where something standing goes: on the clicked floor / counter / table, or in front of a
   * clicked wall — on its room side, also when the wall was clicked from outside.
   */
  const standingPoint = (): [number, number, number] | null => {
    const wall = wallAt(index, hit);
    if (wall) {
      const [x, , z] = wall.roomPoint;
      const [nx, , nz] = wall.normal;
      return [x + nx * WALL_GAP_M, floorY, z + nz * WALL_GAP_M];
    }
    const normalY = hit?.face
      ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y
      : 0;
    return placementPoint(
      hit ? { point: hit.point.toArray(), normalY } : null,
      { origin: ray.origin.toArray(), direction: ray.direction.toArray() },
      floorY,
    );
  };

  if (placing.kind === 'object') {
    const point = standingPoint();
    if (point) store.placeObject(placing.modelId, point);
    return;
  }

  if (placing.kind === 'ceiling') {
    let point = hit?.point;
    if (!point && ray.direction.y < -1e-6) {
      point = ray.origin
        .clone()
        .addScaledVector(ray.direction, (floorY - ray.origin.y) / ray.direction.y);
    }
    const center = point ?? index.bounds.getCenter(new Vector3());
    const spot: [number, number] = [center.x, center.z];
    // Between the walls, not over them.
    const inside = roomInterior(
      [...index.parts.values()].map((entry) => entry.info),
      roomMin,
      roomMax,
    );
    const result = ceilingForRoom(
      placing.template,
      spot,
      { minX: inside.min[0], minZ: inside.min[2], maxX: inside.max[0], maxZ: inside.max[2] },
      store.ceilings,
    );
    if ('change' in result) {
      store.updateCeiling(result.change.id, result.change);
      store.selectItem({ kind: 'ceiling', id: result.change.id });
    } else {
      store.addCeiling(result.add);
    }
    return;
  }

  if (placing.kind === 'light') {
    const mount = lightTemplate(placing.template).mount;
    if (mount === 'wall') {
      const wall = wallAt(index, hit);
      if (!wall) return;
      store.addLights([
        makeLight(placing.template, [wall.roomPoint[0], hit!.point.y, wall.roomPoint[2]], {
          floorY,
          normal: wall.normal,
        }),
      ]);
      return;
    }
    if (mount === 'ceiling') {
      // Above the clicked spot, on the ceiling (or under a false ceiling there). A click on a
      // wall (from outside, or its room side) puts the light just inside that wall.
      const wall = wallAt(index, hit);
      let point: Vector3 | undefined = wall
        ? new Vector3(...wall.roomPoint).addScaledVector(new Vector3(...wall.normal), 0.3)
        : hit?.point;
      if (!point && ray.direction.y < -1e-6) {
        point = ray.origin
          .clone()
          .addScaledVector(ray.direction, (floorY - ray.origin.y) / ray.direction.y);
      }
      if (!point) return;
      // Always under the ceiling: between the walls.
      const inside = roomInterior(
        [...index.parts.values()].map((entry) => entry.info),
        roomMin,
        roomMax,
      );
      const clamp = (value: number, low: number, high: number) =>
        low < high ? Math.min(Math.max(value, low), high) : (low + high) / 2;
      const x = clamp(point.x, inside.min[0] + 0.1, inside.max[0] - 0.1);
      const z = clamp(point.z, inside.min[2] + 0.1, inside.max[2] - 0.1);
      const y = mountHeightAt(x, z, modelCeilingY(index), store.ceilings);
      store.addLights([makeLight(placing.template, [x, y, z], { floorY })]);
      return;
    }
    // Lamps stand on the floor, a table or a counter.
    const point = standingPoint();
    if (point) store.addLights([makeLight(placing.template, point, { floorY })]);
    return;
  }

  // Windows and wall panels go onto walls: the click must land on one.
  const wall = wallAt(index, hit);
  if (!wall) return;
  if (placing.kind === 'window') {
    store.addWindow(
      makeWindow(placing.template, wall.roomPoint, wall.normal, wall.thickness, floorY),
    );
  } else {
    store.addWallPanel(makeWallPanel(placing.template, wall.roomPoint, wall.normal, floorY));
  }
}

/**
 * Where a click landed on a wall: the point on the wall's room side, the direction into the
 * room, and the wall's thickness (measured through it). Null when it was not a wall.
 */
function wallAt(
  index: PartIndex,
  hit: Intersection | undefined,
): {
  roomPoint: [number, number, number];
  normal: [number, number, number];
  thickness: number;
} | null {
  const key = hit ? partKeyOf(hit.object) : null;
  if (!hit?.face || !key || index.parts.get(key)?.info.category !== 'WALL') return null;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  normal.y = 0;
  if (normal.lengthSq() < 0.25) return null; // top or bottom of the wall
  normal.normalize();
  const center = index.bounds.getCenter(new Vector3());
  const toRoom = center.sub(hit.point).setY(0);
  const roomSide = normal.dot(toRoom) >= 0;
  if (!roomSide) normal.negate(); // now points into the room

  // Measure the wall: from just inside it, how far to its other face?
  const through = roomSide ? normal.clone().negate() : normal.clone();
  const probe = new Raycaster(hit.point.clone().addScaledVector(through, 0.002), through, 0, 2);
  const back = probe.intersectObject(hit.object, false)[0];
  const thickness = back ? Math.min(0.8, Math.max(0.05, back.distance + 0.002)) : DEFAULT_WALL_M;
  const roomPoint = roomSide ? hit.point : hit.point.clone().addScaledVector(normal, thickness);
  return { roomPoint: roomPoint.toArray(), normal: normal.toArray(), thickness };
}

/** Lets the Render window reach the live scene and renderer (outside the store). */
function SceneBridge() {
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);
  useEffect(() => setSceneReader(() => ({ scene, gl })), [scene, gl]);
  return null;
}

/** Orbit mode: starts with the whole room in view; drag to rotate, right-drag to pan, scroll to zoom. */
function OrbitRig({ bounds, resetToken }: { bounds: Box3; resetToken: number }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const request = useEditorStore((state) => state.cameraRequest);
  const consumeRequest = useEditorStore((state) => state.consumeCameraRequest);

  useEffect(() => {
    const center = bounds.getCenter(new Vector3());
    const radius = Math.max(bounds.getBoundingSphere(new Sphere()).radius, 0.5);
    const distance = radius / Math.sin((camera.fov * Math.PI) / 360);
    camera.position
      .copy(center)
      .addScaledVector(new Vector3(1, 0.85, 1.15).normalize(), distance * 0.9);
    camera.near = Math.max(0.01, distance / 2000);
    camera.far = distance * 20;
    camera.updateProjectionMatrix();
    controls.current?.target.copy(center);
    controls.current?.update();
  }, [bounds, resetToken, camera]);

  useEffect(
    () =>
      setCameraReader(() => ({
        mode: 'orbit',
        position: camera.position.toArray(),
        target: (controls.current?.target ?? new Vector3()).toArray(),
        fovDeg: camera.fov,
      })),
    [camera],
  );

  // Zoom buttons: move towards the point the camera looks at (or back).
  useEffect(
    () =>
      setZoomer((step) => {
        const target = controls.current?.target;
        if (!target) return;
        const offset = camera.position.clone().sub(target);
        offset.multiplyScalar(step > 0 ? 0.8 : 1.25);
        if (offset.length() < 0.3) offset.setLength(0.3);
        camera.position.copy(target).add(offset);
        controls.current?.update();
      }),
    [camera],
  );

  // Go to a saved view (runs after the start position above).
  useEffect(() => {
    if (!request || request.view.mode !== 'orbit') return;
    const { position, target, fovDeg } = request.view;
    camera.position.set(...position);
    camera.fov = fovDeg;
    camera.updateProjectionMatrix();
    controls.current?.target.set(...target);
    controls.current?.update();
    consumeRequest(request.token);
  }, [request, camera, consumeRequest]);

  // Scroll zooms towards the mouse pointer, not just the middle of the screen.
  return <OrbitControls ref={controls} makeDefault zoomToCursor />;
}

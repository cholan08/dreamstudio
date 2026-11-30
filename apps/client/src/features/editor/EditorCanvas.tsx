import { Html, OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { Sphere, Vector3, type Box3, type PerspectiveCamera } from 'three';
import type { CategoryVisibility } from '../viewer/categories';
import { setCameraReader, setSceneReader } from './cameraBridge';
import { useEditorStore } from './editorStore';
import { placementPoint } from './furniture';
import { furnitureIdOf, PlacedFurniture } from './PlacedFurniture';
import { SceneLights } from './SceneLights';
import {
  applyMaterials,
  buildPartIndex,
  isVisibleInScene,
  modelInfoFromIndex,
  partKeyOf,
} from './sceneModel';
import { WalkControls } from './WalkControls';

interface EditorCanvasProps {
  url: string;
  visibility: CategoryVisibility;
  /** Changing it puts the camera back to its start position. */
  resetToken: number;
}

/**
 * The 3D editor view: the model with the chosen materials, lights and furniture.
 * Click a part or a piece of furniture to select it; while placing, click where it should go.
 */
export function EditorCanvas({ url, visibility, resetToken }: EditorCanvasProps) {
  const clearSelection = useEditorStore((state) => state.clearSelection);
  // Paused while a photoreal image renders, so the graphics chip works on that alone.
  const rendering = useEditorStore((state) => state.rendering);
  return (
    <Canvas
      frameloop={rendering ? 'never' : 'always'}
      shadows="percentage"
      camera={{ position: [6, 5, 6], fov: 50, near: 0.05, far: 500 }}
      onPointerMissed={() => clearSelection()}
    >
      <Suspense
        fallback={
          <Html center className="whitespace-nowrap text-sm text-neutral-500">
            Loading 3D model…
          </Html>
        }
      >
        <EditableModel url={url} visibility={visibility} resetToken={resetToken} />
      </Suspense>
      <SceneBridge />
    </Canvas>
  );
}

function EditableModel({ url, visibility, resetToken }: EditorCanvasProps) {
  // useGLTF decodes the meshopt-compressed geometry the importer writes.
  const { scene } = useGLTF(url);
  const index = useMemo(() => buildPartIndex(scene), [scene]);
  const assignments = useEditorStore((state) => state.assignments);
  const selected = useEditorStore((state) => state.selected);
  const mode = useEditorStore((state) => state.mode);
  const setModel = useEditorStore((state) => state.setModel);
  const select = useEditorStore((state) => state.select);
  const toggleSelect = useEditorStore((state) => state.toggleSelect);
  const clearSelection = useEditorStore((state) => state.clearSelection);
  const library = useEditorStore((state) => state.library);
  const aliases = useEditorStore((state) => state.aliases);
  const placingModelId = useEditorStore((state) => state.placingModelId);
  const placeObject = useEditorStore((state) => state.placeObject);
  const selectObject = useEditorStore((state) => state.selectObject);
  const gl = useThree((state) => state.gl);
  const floorY = index.bounds.min.y;

  // Crosshair while a model waits to be placed.
  useEffect(() => {
    gl.domElement.style.cursor = placingModelId ? 'crosshair' : '';
    return () => {
      gl.domElement.style.cursor = '';
    };
  }, [gl, placingModelId]);

  useEffect(() => {
    setModel(modelInfoFromIndex(index));
    return () => setModel(null);
  }, [index, setModel]);

  useEffect(() => {
    for (const entry of index.parts.values()) {
      entry.object.visible = visibility[entry.info.category] ?? !entry.info.hiddenByDefault;
    }
  }, [index, visibility]);

  useEffect(() => {
    applyMaterials(index, assignments, new Set(selected), { library, aliases });
  }, [index, assignments, selected, library, aliases]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > 4) return; // a drag (rotating / looking around), not a click
    const hit = event.intersections.find((intersection) => isVisibleInScene(intersection.object));

    if (placingModelId) {
      const normalY = hit?.face
        ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y
        : 0;
      const point = placementPoint(
        hit ? { point: hit.point.toArray(), normalY } : null,
        { origin: event.ray.origin.toArray(), direction: event.ray.direction.toArray() },
        floorY,
      );
      if (point) placeObject(placingModelId, point);
      return;
    }

    const objectId = hit ? furnitureIdOf(hit.object) : null;
    if (objectId) {
      selectObject(objectId);
      return;
    }
    const key = hit ? partKeyOf(hit.object) : null;
    if (!key) {
      clearSelection();
      return;
    }
    const { shiftKey, ctrlKey, metaKey } = event.nativeEvent;
    if (shiftKey || ctrlKey || metaKey) toggleSelect(key);
    else select([key]);
  };

  return (
    <>
      <group onClick={handleClick}>
        <primitive object={scene} />
        <PlacedFurniture />
        {/* While placing: an invisible floor catches clicks beside the room's own floor. */}
        {placingModelId && (
          <mesh visible={false} position-y={floorY} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[1000, 1000]} />
          </mesh>
        )}
      </group>
      <SceneLights bounds={index.bounds} />
      {mode === 'orbit' ? (
        <OrbitRig bounds={index.bounds} resetToken={resetToken} />
      ) : (
        <WalkControls bounds={index.bounds} resetToken={resetToken} />
      )}
    </>
  );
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

  return <OrbitControls ref={controls} makeDefault />;
}

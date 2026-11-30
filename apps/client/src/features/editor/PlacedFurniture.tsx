import { TransformControls, useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Box3,
  BoxGeometry,
  EdgesGeometry,
  Vector3,
  type Group,
  type Mesh,
  type Object3D,
} from 'three';
import { clone as cloneWithSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { LibraryModel, PlacedObject } from '@dreamstudio/shared';
import { furnitureFileUrl } from '../../api/furniture';
import { useEditorStore } from './editorStore';
import { normalizeDeg, ROTATION_SNAP_DEG } from './furniture';

const DEG = Math.PI / 180;
const groupName = (id: string) => `furniture-${id}`;

/** The placed object (its ID) a clicked mesh belongs to, or null. */
export function furnitureIdOf(object: Object3D | null): string | null {
  for (let current = object; current; current = current.parent) {
    const id: unknown = current.userData.placedObjectId;
    if (typeof id === 'string') return id;
  }
  return null;
}

/** A model that fails to load is left out instead of breaking the whole 3D view. */
class SkipOnError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** All furniture placed in the room, plus the move / rotate handle on the selected one. */
export function PlacedFurniture() {
  const furniture = useEditorStore((state) => state.furniture);
  const library = useEditorStore((state) => state.furnitureLibrary);
  const selectedObjectId = useEditorStore((state) => state.selectedObjectId);
  const mode = useEditorStore((state) => state.mode);
  const rendering = useEditorStore((state) => state.rendering);
  return (
    <>
      {furniture.map((object) => {
        const model = library[object.modelId];
        if (!model) return null;
        return (
          <SkipOnError key={object.id}>
            {/* Each model loads on its own; the room stays visible meanwhile. */}
            <Suspense fallback={null}>
              <PlacedModel
                object={object}
                model={model}
                selected={object.id === selectedObjectId}
              />
            </Suspense>
          </SkipOnError>
        );
      })}
      {mode === 'orbit' && selectedObjectId && !rendering && (
        <FurnitureMover objectId={selectedObjectId} />
      )}
    </>
  );
}

/** One placed model, standing on its position (bottom centre), turned around the vertical axis. */
function PlacedModel({
  object,
  model,
  selected,
}: {
  object: PlacedObject;
  model: LibraryModel;
  selected: boolean;
}) {
  const { scene } = useGLTF(furnitureFileUrl(model));
  // useGLTF caches the file: every placed copy needs its own object tree.
  const { copy, offset, size } = useMemo(() => {
    const copy = cloneWithSkeleton(scene);
    copy.traverse((child) => {
      if ((child as Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    const box = new Box3().setFromObject(copy);
    const center = box.getCenter(new Vector3());
    const extent = box.getSize(new Vector3());
    return {
      copy,
      offset: [-center.x, -box.min.y, -center.z] as [number, number, number],
      size: [extent.x, extent.y, extent.z] as [number, number, number],
    };
  }, [scene]);

  const outline = useMemo(
    () => new EdgesGeometry(new BoxGeometry(size[0] + 0.02, size[1] + 0.02, size[2] + 0.02)),
    [size],
  );
  useEffect(() => () => outline.dispose(), [outline]);

  return (
    <group
      name={groupName(object.id)}
      position={object.position}
      rotation={[0, object.rotationYDeg * DEG, 0]}
      userData={{ placedObjectId: object.id }}
    >
      <primitive object={copy} position={offset} />
      {selected && (
        <lineSegments geometry={outline} position-y={size[1] / 2} raycast={() => null}>
          <lineBasicMaterial color="#3b82f6" />
        </lineSegments>
      )}
    </group>
  );
}

/** Handle to drag the selected furniture over the floor or turn it; saved when you let go. */
function FurnitureMover({ objectId }: { objectId: string }) {
  const scene = useThree((state) => state.scene);
  const updateObject = useEditorStore((state) => state.updateObject);
  const transformMode = useEditorStore((state) => state.transformMode);
  const [target, setTarget] = useState<Group | null>(null);

  // The model may still be loading, or be re-created by undo: look for its group until found.
  useFrame(() => {
    if (target?.parent && target.name === groupName(objectId)) return;
    const found = (scene.getObjectByName(groupName(objectId)) as Group | undefined) ?? null;
    if (found !== target) setTarget(found);
  });

  if (!target) return null;
  const rotating = transformMode === 'rotate';
  return (
    <TransformControls
      object={target}
      mode={rotating ? 'rotate' : 'translate'}
      showX={!rotating}
      showY={rotating}
      showZ={!rotating}
      rotationSnap={ROTATION_SNAP_DEG * DEG}
      size={0.8}
      onMouseUp={() => {
        // Read the turn from the direction the object's x axis points (robust past ±90°).
        const xAxis = new Vector3(1, 0, 0).applyQuaternion(target.quaternion);
        const yawDeg = normalizeDeg(Math.round((Math.atan2(-xAxis.z, xAxis.x) / DEG) * 10) / 10);
        target.rotation.set(0, yawDeg * DEG, 0);
        const { x, y, z } = target.position;
        updateObject(objectId, { position: [x, y, z], rotationYDeg: yawDeg });
      }}
    />
  );
}

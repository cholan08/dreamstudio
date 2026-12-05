import { TransformControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Vector3, type Object3D } from 'three';
import { useEditorStore, type ItemRef } from './editorStore';
import { normalizeDeg, ROTATION_SNAP_DEG } from './furniture';
import { endDrag, interaction } from './interaction';

const DEG = Math.PI / 180;

/** Name of the three.js group of a room item, so handles and drags can find it. */
export const itemGroupName = (ref: ItemRef): string => `item-${ref.kind}-${ref.id}`;

/** The room item (furniture, light, ceiling, window) a clicked mesh belongs to, or null. */
export function itemRefOf(object: Object3D | null): ItemRef | null {
  for (let current = object; current; current = current.parent) {
    const ref = current.userData.itemRef as ItemRef | undefined;
    if (ref) return ref;
  }
  return null;
}

/** Turn of a group around the vertical axis, from where its x axis points (robust past ±90°). */
export function yawDegOf(object: Object3D): number {
  const xAxis = new Vector3(1, 0, 0).applyQuaternion(object.quaternion);
  return normalizeDeg(Math.round((Math.atan2(-xAxis.z, xAxis.x) / DEG) * 10) / 10);
}

/**
 * Move / turn handle on the selected item, in world directions (red = x, green = up,
 * blue = z). Works in Orbit and Walk mode. The new place is saved when the mouse is let go.
 */
export function ItemMover({ item }: { item: ItemRef }) {
  const scene = useThree((state) => state.scene);
  const transformMode = useEditorStore((state) => state.transformMode);
  // Which kind of light (they move differently: wall lights along their wall, strips can turn).
  const lightType = useEditorStore((state) =>
    item.kind === 'light'
      ? state.lighting.lights.find((light) => light.id === item.id)?.type
      : undefined,
  );
  const [target, setTarget] = useState<Object3D | null>(null);
  const controls = useRef<ComponentRef<typeof TransformControls>>(null);

  // The item may still be loading, or be re-created by undo: look for its group until found.
  useFrame(() => {
    const name = itemGroupName(item);
    if (!(target?.parent && target.name === name)) {
      const found = scene.getObjectByName(name) ?? null;
      if (found !== target) setTarget(found);
    }
    // Walk mode must not look around while the pointer is on a handle.
    const handle = controls.current as unknown as { axis?: string | null } | null;
    interaction.gizmoHover = Boolean(handle?.axis);
  });
  useEffect(
    () => () => {
      interaction.gizmoHover = false;
    },
    [],
  );

  if (!target) return null;
  const turnable =
    item.kind === 'object' ||
    item.kind === 'ceiling' ||
    lightType === 'led' ||
    lightType === 'track';
  const rotating = transformMode === 'rotate' && turnable;

  const save = () => {
    const store = useEditorStore.getState();
    const { x, y, z } = target.position;
    switch (item.kind) {
      case 'object': {
        const yaw = yawDegOf(target);
        target.rotation.set(0, yaw * DEG, 0);
        store.updateObject(item.id, { position: [x, y, z], rotationYDeg: yaw });
        break;
      }
      case 'light': {
        if (lightType === 'led' || lightType === 'track' || lightType === 'wall') {
          const yaw = yawDegOf(target);
          target.rotation.set(0, yaw * DEG, 0);
          store.updateLight(item.id, { position: [x, y, z], rotationYDeg: yaw });
        } else {
          store.updateLight(item.id, { position: [x, y, z] });
        }
        break;
      }
      case 'ceiling': {
        const yaw = yawDegOf(target);
        target.rotation.set(0, yaw * DEG, 0);
        store.updateCeiling(item.id, { center: [x, z], rotationYDeg: yaw });
        break;
      }
      case 'window':
        store.updateWindow(item.id, { position: [x, y, z] });
        break;
      case 'panel':
        store.updateWallPanel(item.id, { position: [x, y, z] });
        break;
    }
  };

  // Windows and panels slide along their wall (their own x) and up / down; ceilings stay at
  // the ceiling.
  const isWindow = item.kind === 'window' || item.kind === 'panel' || lightType === 'wall';
  return (
    <TransformControls
      ref={controls}
      object={target}
      mode={rotating ? 'rotate' : 'translate'}
      space={isWindow ? 'local' : 'world'}
      showX={!rotating}
      showY={rotating || item.kind !== 'ceiling'}
      showZ={!rotating && !isWindow}
      rotationSnap={ROTATION_SNAP_DEG * DEG}
      size={0.9}
      onMouseDown={() => {
        interaction.gizmoDragging = true;
      }}
      onMouseUp={() => {
        endDrag();
        save();
      }}
    />
  );
}

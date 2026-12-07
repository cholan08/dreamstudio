import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Quaternion, Vector3 } from 'three';
import { useEditorStore } from './editorStore';
import type { PartIndex } from './sceneModel';
import { boxOf, doorMotion, type Box, type DoorMotion } from './units';

/** Seconds to open or close a door. */
const DURATION_S = 0.6;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const pivot = new Vector3();
const axis = new Vector3();
const turn = new Quaternion();

/**
 * Opens and closes cabinet doors (live view, photoreal images and videos). The hinge side is
 * worked out from the handle; the door's group turns around its hinge edge.
 */
export function Doors({ index }: { index: PartIndex }) {
  const openDoors = useEditorStore((state) => state.openDoors);
  const progress = useRef(new Map<string, number>());

  const motions = useMemo(() => {
    const boxFor = (keys: string[], keep: (key: string) => boolean): Box | null =>
      boxOf(
        keys
          .filter(keep)
          .map((key) => index.parts.get(key)?.info)
          .filter((info) => info && !info.hiddenByDefault && info.sizeMm.some((value) => value > 0))
          .map((info) => ({ min: info!.boundsMin, max: info!.boundsMax })),
      );
    const doorParts = new Set([...index.doors.values()].flatMap((door) => door.partKeys));
    const center = index.bounds.getCenter(new Vector3()).toArray() as [number, number, number];
    const result = new Map<string, DoorMotion>();
    for (const door of index.doors.values()) {
      const isHardware = (key: string) => Boolean(index.parts.get(key)?.info.hardware);
      const panel = boxFor(door.partKeys, (key) => !isHardware(key));
      if (!panel) continue;
      const handle = boxFor(door.partKeys, isHardware);
      const unitKeys = door.unitId ? (index.units.get(door.unitId)?.partKeys ?? []) : [];
      const body = boxFor(unitKeys, (key) => !doorParts.has(key) && !isHardware(key));
      result.set(door.id, doorMotion(panel, handle, body, center));
    }
    return result;
  }, [index]);

  // Close every door again when the model goes away (the loaded model is cached and shared).
  useEffect(
    () => () => {
      for (const door of index.doors.values()) {
        door.object.position.set(0, 0, 0);
        door.object.quaternion.identity();
        door.object.updateMatrixWorld(true);
      }
      progress.current.clear();
    },
    [index],
  );

  useFrame((_, delta) => {
    for (const door of index.doors.values()) {
      const motion = motions.get(door.id);
      if (!motion) continue;
      const target = openDoors[door.id] ? 1 : 0;
      const current = progress.current.get(door.id) ?? 0;
      if (current === target) continue;
      const step = Math.min(delta, 0.1) / DURATION_S;
      const next = target > current ? Math.min(1, current + step) : Math.max(0, current - step);
      progress.current.set(door.id, next);

      const amount = ease(next);
      const object = door.object;
      if (motion.type === 'slide') {
        object.quaternion.identity();
        object.position.set(...motion.offset).multiplyScalar(amount);
      } else {
        // Turn around the hinge line: rotate, then move so the hinge stays where it is.
        pivot.set(...motion.pivot);
        axis.set(...motion.axis);
        turn.setFromAxisAngle(axis, motion.angle * amount);
        object.quaternion.copy(turn);
        object.position.copy(pivot).sub(pivot.clone().applyQuaternion(turn));
      }
      object.updateMatrixWorld(true);
    }
  });

  return null;
}

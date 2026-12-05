import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3, type Box3, type PerspectiveCamera } from 'three';
import { setCameraReader, setZoomer } from './cameraBridge';
import { directionFromLook, lookFromTarget, MAX_PITCH } from './cameraViews';
import { useEditorStore } from './editorStore';
import { interaction } from './interaction';

const EYE_HEIGHT = 1.6;
const WALK_SPEED = 1.4; // metres per second
const RUN_SPEED = 3;
const LOOK_SPEED = 0.004; // radians per pixel dragged
/** Mouse wheel: metres per notch (forward / back). */
const WHEEL_STEP = 0.35;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Walk mode: the camera stands at eye height in the room.
 * Drag to look around · W A S D / arrow keys or the mouse wheel to move · Shift to go faster.
 * Clicks still select parts (a drag is not a click). No collision with walls yet.
 */
export function WalkControls({ bounds, resetToken }: { bounds: Box3; resetToken: number }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const element = useThree((state) => state.gl.domElement);
  const keys = useRef(new Set<string>());
  const look = useRef({ yaw: 0, pitch: 0 });
  const floorY = bounds.min.y;
  const request = useEditorStore((state) => state.cameraRequest);
  const consumeRequest = useEditorStore((state) => state.consumeCameraRequest);

  // Start in the middle of the room.
  useEffect(() => {
    const center = bounds.getCenter(new Vector3());
    camera.position.set(center.x, floorY + EYE_HEIGHT, center.z);
    look.current = { yaw: 0, pitch: 0 };
    camera.near = 0.05;
    camera.far = 200;
    camera.updateProjectionMatrix();
  }, [bounds, resetToken, camera, floorY]);

  useEffect(
    () =>
      setCameraReader(() => {
        const [dx, dy, dz] = directionFromLook(look.current.yaw, look.current.pitch);
        const { x, y, z } = camera.position;
        return {
          mode: 'walk',
          position: [x, y, z],
          target: [x + dx, y + dy, z + dz],
          fovDeg: camera.fov,
        };
      }),
    [camera],
  );

  // Go to a saved view (runs after the start position above).
  useEffect(() => {
    if (!request || request.view.mode !== 'walk') return;
    const { position, target, fovDeg } = request.view;
    camera.position.set(position[0], floorY + EYE_HEIGHT, position[2]);
    look.current = lookFromTarget(position, target);
    camera.fov = fovDeg;
    camera.updateProjectionMatrix();
    consumeRequest(request.token);
  }, [request, camera, floorY, consumeRequest]);

  // Step forward / back along the view direction (wheel and the zoom buttons).
  useEffect(() => {
    const step = (metres: number) => {
      const yaw = look.current.yaw;
      camera.position.x += -Math.sin(yaw) * metres;
      camera.position.z += -Math.cos(yaw) * metres;
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      step((event.deltaY < 0 ? 1 : -1) * WHEEL_STEP * (event.shiftKey ? 2 : 1));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    const unregister = setZoomer((value) => step(value * 0.5));
    return () => {
      element.removeEventListener('wheel', wheel);
      unregister();
    };
  }, [element, camera]);

  useEffect(() => {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      // Dragging a handle or a piece of furniture moves that, not the view.
      if (interaction.gizmoHover || interaction.gizmoDragging || interaction.itemDragging) return;
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
    };
    const move = (event: PointerEvent) => {
      if (!dragging || interaction.itemDragging || interaction.gizmoDragging) return;
      // "Drag the room": moving the mouse right turns the view left.
      look.current.yaw += (event.clientX - lastX) * LOOK_SPEED;
      look.current.pitch = Math.max(
        -MAX_PITCH,
        Math.min(MAX_PITCH, look.current.pitch + (event.clientY - lastY) * LOOK_SPEED),
      );
      lastX = event.clientX;
      lastY = event.clientY;
    };
    const up = () => {
      dragging = false;
    };
    const keyDown = (event: KeyboardEvent) => {
      if (!isTyping(event.target)) keys.current.add(event.code);
    };
    const keyUp = (event: KeyboardEvent) => keys.current.delete(event.code);
    const clear = () => keys.current.clear();

    element.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', clear);
    const pressed = keys.current;
    return () => {
      element.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', clear);
      pressed.clear();
    };
  }, [element]);

  useFrame((_, delta) => {
    const k = keys.current;
    const fast = k.has('ShiftLeft') || k.has('ShiftRight');
    const step = (fast ? RUN_SPEED : WALK_SPEED) * Math.min(delta, 0.1);
    const forward =
      (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const strafe =
      (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
      (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const { yaw, pitch } = look.current;

    if (forward !== 0 || strafe !== 0) {
      // Forward is −Z turned by yaw; right is +X turned by yaw.
      camera.position.x += (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * step;
      camera.position.z += (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * step;
    }
    camera.position.y = floorY + EYE_HEIGHT;
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  });

  return null;
}

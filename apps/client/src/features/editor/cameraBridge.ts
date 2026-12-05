import type { Scene, WebGLRenderer } from 'three';
import type { CameraView } from '@dreamstudio/shared';

/** Where the camera is now (a view without ID and name). */
export type CameraState = Omit<CameraView, 'id' | 'name'>;

export interface SceneAccess {
  scene: Scene;
  gl: WebGLRenderer;
}

// The 3D view registers these while it is shown. Kept outside the store on purpose:
// the store holds plain data only, never three.js objects.
let cameraReader: (() => CameraState) | null = null;
let sceneReader: (() => SceneAccess) | null = null;

/** Registers the active camera controls; returns the function that unregisters them. */
export function setCameraReader(reader: () => CameraState): () => void {
  cameraReader = reader;
  return () => {
    if (cameraReader === reader) cameraReader = null;
  };
}

export const readCamera = (): CameraState | null => cameraReader?.() ?? null;

export function setSceneReader(reader: () => SceneAccess): () => void {
  sceneReader = reader;
  return () => {
    if (sceneReader === reader) sceneReader = null;
  };
}

export const readScene = (): SceneAccess | null => sceneReader?.() ?? null;

// Zoom buttons: the active camera controls register how they move closer / further.
let zoomer: ((step: number) => void) | null = null;

export function setZoomer(handler: (step: number) => void): () => void {
  zoomer = handler;
  return () => {
    if (zoomer === handler) zoomer = null;
  };
}

/** Moves the camera closer (positive) or further away (negative). */
export const zoomCamera = (step: number) => zoomer?.(step);

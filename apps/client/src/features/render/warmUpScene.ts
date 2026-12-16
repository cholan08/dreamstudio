import {
  BoxGeometry,
  DataTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  FloatType,
  Mesh,
  MeshStandardMaterial,
  RGBAFormat,
  Scene,
} from 'three';
import type { CameraState } from '../editor/cameraBridge';

/** Looks at the practice box. */
export const WARM_UP_CAMERA: CameraState = {
  mode: 'orbit',
  position: [0, 1.2, 3],
  target: [0, 0.4, 0],
  fovDeg: 50,
};

/**
 * A tiny practice scene for getting the graphics chip ready. The path tracer's programs depend on
 * which vertex data the scene has (UV sets, vertex colours: `updateUvAttributesFromScene` in
 * three-gpu-pathtracer's `PathtracerBVHComputeData`), so it has what our rooms have: UV sets 0
 * and 1 (real-size texture coordinates), no vertex colours. Then the real scene reuses the
 * programs compiled for it.
 */
export function warmUpScene(): { scene: Scene; dispose: () => void } {
  const geometry = new BoxGeometry(1, 1, 1);
  const uv = geometry.getAttribute('uv');
  if (uv) geometry.setAttribute('uv1', uv.clone());
  const map = new DataTexture(new Uint8Array([200, 180, 150, 255]), 1, 1);
  map.channel = 1;
  map.needsUpdate = true;
  const material = new MeshStandardMaterial({ map, roughness: 0.6 });
  const sky = new DataTexture(new Float32Array(8 * 4 * 4).fill(0.5), 8, 4, RGBAFormat, FloatType);
  sky.mapping = EquirectangularReflectionMapping;
  sky.needsUpdate = true;
  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(2, 4, 3);

  const scene = new Scene();
  scene.add(new Mesh(geometry, material), sun);
  scene.environment = sky;
  return {
    scene,
    dispose: () => {
      geometry.dispose();
      material.dispose();
      map.dispose();
      sky.dispose();
    },
  };
}

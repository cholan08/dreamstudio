import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PMREMGenerator } from 'three';
import { RoomEnvironment as RoomEnvironmentScene } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Soft studio lighting generated in the browser (nothing is downloaded).
 * Gives materials realistic reflections. Built once; brightness changes instantly.
 */
export function RoomEnvironment({ intensity = 1 }: { intensity?: number }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const environmentScene = new RoomEnvironmentScene();
    const texture = pmrem.fromScene(environmentScene, 0.04).texture;
    scene.environment = texture;
    return () => {
      scene.environment = null;
      texture.dispose();
      environmentScene.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    scene.environmentIntensity = intensity;
  }, [scene, intensity]);

  return null;
}

import { TransformControls } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Color,
  Object3D,
  Sphere,
  Vector3,
  type Box3,
  type DirectionalLight,
  type Group,
} from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { CeilingLight, LedStrip, SceneLight } from '@dreamstudio/shared';
import { RoomEnvironment } from '../viewer/RoomEnvironment';
import { useEditorStore } from './editorStore';
import {
  downlightIntensity,
  ENVIRONMENT_PRESETS,
  environmentIntensity,
  kelvinToRgb,
  LED_STRIP_WIDTH_M,
  ledIntensity,
  sunAppearance,
  sunDirection,
} from './lighting';

// LED strips are RectAreaLights; standard materials need these shader uniforms once.
RectAreaLightUniformsLib.init();

const toColor = (kelvin: number) => new Color().setRGB(...kelvinToRgb(kelvin));

/** All lighting of the scene: environment, sun with shadows, ceiling lights, LED strips. */
export function SceneLights({ bounds }: { bounds: Box3 }) {
  const lighting = useEditorStore((state) => state.lighting);
  const selectedLightId = useEditorStore((state) => state.selectedLightId);
  const mode = useEditorStore((state) => state.mode);
  const rendering = useEditorStore((state) => state.rendering);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    gl.toneMappingExposure = lighting.exposure;
  }, [gl, lighting.exposure]);

  const background = ENVIRONMENT_PRESETS[lighting.environment.preset].background;
  useEffect(() => {
    scene.background = new Color(background);
  }, [scene, background]);

  return (
    <>
      <RoomEnvironment intensity={environmentIntensity(lighting)} />
      {lighting.sun.enabled && <Sun bounds={bounds} />}
      {lighting.lights.map((light) =>
        light.type === 'ceiling' ? (
          <CeilingLightView key={light.id} light={light} selected={light.id === selectedLightId} />
        ) : (
          <LedStripView key={light.id} light={light} selected={light.id === selectedLightId} />
        ),
      )}
      {mode === 'orbit' && selectedLightId && !rendering && (
        <LightMover lightId={selectedLightId} />
      )}
    </>
  );
}

/** Sunlight from the time of day and direction; casts shadows over the whole room. */
function Sun({ bounds }: { bounds: Box3 }) {
  const sun = useEditorStore((state) => state.lighting.sun);
  const shadows = useEditorStore((state) => state.lighting.shadows);
  const light = useRef<DirectionalLight>(null);
  const [target] = useState(() => new Object3D());

  const { center, radius } = useMemo(() => {
    const sphere = bounds.getBoundingSphere(new Sphere());
    return { center: sphere.center.clone(), radius: Math.max(sphere.radius, 1) };
  }, [bounds]);

  const { vector } = sunDirection(sun.hour, sun.azimuthDeg);
  const { temperatureK, strength } = sunAppearance(sun.hour);
  const position = new Vector3(...vector).multiplyScalar(radius * 2).add(center);

  // Fit the shadow area to the room.
  useEffect(() => {
    const current = light.current;
    if (!current) return;
    const camera = current.shadow.camera;
    camera.left = -radius;
    camera.right = radius;
    camera.top = radius;
    camera.bottom = -radius;
    camera.near = 0.1;
    camera.far = radius * 4;
    camera.updateProjectionMatrix();
  }, [radius]);

  return (
    <>
      <primitive object={target} position={center} />
      <directionalLight
        ref={light}
        position={position}
        target={target}
        color={toColor(temperatureK)}
        intensity={sun.intensity * strength}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
    </>
  );
}

/** Light helpers (glowing disc / bar) are not part of photoreal images. */
const useHideHelpers = () => useEditorStore((state) => state.rendering);

function useLightClick(id: string) {
  const selectLight = useEditorStore((state) => state.selectLight);
  return (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > 4) return;
    selectLight(id);
  };
}

/** A downlight: a spotlight pointing down, plus a small glowing disc you can click. */
function CeilingLightView({ light, selected }: { light: CeilingLight; selected: boolean }) {
  const [target] = useState(() => new Object3D());
  const onClick = useLightClick(light.id);
  const hideHelpers = useHideHelpers();
  const color = toColor(light.temperatureK);
  return (
    <group name={`light-${light.id}`} position={light.position}>
      <primitive object={target} position={[0, -1, 0]} />
      <spotLight
        target={target}
        color={color}
        intensity={downlightIntensity(light)}
        angle={(light.beamAngleDeg * Math.PI) / 360}
        penumbra={0.6}
        decay={2}
        distance={0}
      />
      <mesh rotation-x={Math.PI / 2} onClick={onClick} visible={!hideHelpers}>
        <circleGeometry args={[0.06, 24]} />
        <meshBasicMaterial color={selected ? '#3b82f6' : color} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** An LED strip: a flat area light shining down, plus a thin glowing bar you can click. */
function LedStripView({ light, selected }: { light: LedStrip; selected: boolean }) {
  const onClick = useLightClick(light.id);
  const hideHelpers = useHideHelpers();
  const color = toColor(light.temperatureK);
  return (
    <group
      name={`light-${light.id}`}
      position={light.position}
      rotation-y={(light.rotationYDeg * Math.PI) / 180}
    >
      <rectAreaLight
        width={light.lengthM}
        height={LED_STRIP_WIDTH_M}
        color={color}
        intensity={ledIntensity(light)}
        rotation-x={-Math.PI / 2}
      />
      <mesh onClick={onClick} visible={!hideHelpers}>
        <boxGeometry args={[light.lengthM, 0.006, 0.02]} />
        <meshBasicMaterial color={selected ? '#3b82f6' : color} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Arrows to drag the selected light; the new position is saved when you let go. */
function LightMover({ lightId }: { lightId: string }) {
  const scene = useThree((state) => state.scene);
  const updateLight = useEditorStore((state) => state.updateLight);
  const exists = useEditorStore((state) => state.lighting.lights.some((l) => l.id === lightId));
  const [object, setObject] = useState<Group | null>(null);

  // The light's group is rendered by SceneLights; find it by name once it exists.
  useEffect(() => {
    setObject((scene.getObjectByName(`light-${lightId}`) as Group | undefined) ?? null);
  }, [scene, lightId, exists]);

  if (!object || !exists) return null;
  return (
    <TransformControls
      object={object}
      mode="translate"
      size={0.7}
      onMouseUp={() => {
        const { x, y, z } = object.position;
        updateLight(lightId, { position: [x, y, z] } as Partial<SceneLight>);
      }}
    />
  );
}

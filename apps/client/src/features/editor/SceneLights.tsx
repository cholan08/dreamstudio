import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BackSide,
  Color,
  DoubleSide,
  FrontSide,
  MeshStandardMaterial,
  Object3D,
  Sphere,
  Vector3,
  type Box3,
  type DirectionalLight,
  type Material,
  type Side,
} from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type {
  CeilingLight,
  LampLight,
  LedStrip,
  PendantLight,
  SceneLight,
  TrackLight,
  WallLight,
} from '@dreamstudio/shared';
import { RoomEnvironment } from '../viewer/RoomEnvironment';
import { isItem, useEditorStore } from './editorStore';
import { isBusyDragging } from './interaction';
import { itemGroupName } from './ItemMover';
import {
  ENVIRONMENT_PRESETS,
  environmentIntensity,
  kelvinToRgb,
  LED_STRIP_WIDTH_M,
  ledIntensity,
  sunAppearance,
  sunDirection,
} from './lighting';
import { shadeHeight } from './lightFixtures';
import { lightGroupOf, lightRgb, pointIntensity, spotIntensity, switchLevel } from './lightGroups';
import { highlighted } from './materials';

// LED strips are RectAreaLights; standard materials need these shader uniforms once.
RectAreaLightUniformsLib.init();

const DEG = Math.PI / 180;
const toColor = (kelvin: number) => new Color().setRGB(...kelvinToRgb(kelvin));

/** All lighting of the scene: environment, sun with shadows, and every light fixture. */
export function SceneLights({ bounds, ceilingY }: { bounds: Box3; ceilingY: number }) {
  const lighting = useEditorStore((state) => state.lighting);
  const selectedItem = useEditorStore((state) => state.selectedItem);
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
      {lighting.lights.map((light) => (
        <LightView
          key={light.id}
          light={light}
          level={switchLevel(lighting, lightGroupOf(light))}
          selected={isItem(selectedItem, 'light', light.id)}
          ceilingY={ceilingY}
        />
      ))}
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

// ---- Materials shared by all fixtures ----

const metalWhite = new MeshStandardMaterial({
  name: 'Fixture white',
  color: '#f2f2f0',
  roughness: 0.35,
  metalness: 0.1,
});
const metalDark = new MeshStandardMaterial({
  name: 'Fixture black',
  color: '#262626',
  roughness: 0.4,
  metalness: 0.5,
});

/** A glowing lens / bulb / shade, by colour and brightness (one material per look). */
const glowMaterials = new Map<string, MeshStandardMaterial>();
function glowMaterial(
  rgb: [number, number, number],
  level: number,
  base = '#e8e8e8',
  strength = 2.2,
) {
  const key = `${rgb.map((v) => v.toFixed(3)).join(',')}:${level.toFixed(2)}:${base}:${strength}`;
  let material = glowMaterials.get(key);
  if (!material) {
    material = new MeshStandardMaterial({
      name: 'Light glow',
      color: base,
      emissive: new Color().setRGB(...rgb),
      emissiveIntensity: level * strength,
      roughness: 0.6,
      side: DoubleSide,
    });
    glowMaterials.set(key, material);
  }
  return material;
}

/**
 * Shade material (pendant / lamp): `strength` = how much it glows when the light is on (0 for
 * the outside of an opaque shade). `side` = which side of the surface it paints.
 */
const shadeMaterials = new Map<string, MeshStandardMaterial>();
function shadeMaterial(
  color: string,
  glow: [number, number, number],
  level: number,
  strength: number,
  side: Side = DoubleSide,
) {
  const key = `${color}:${glow.map((v) => v.toFixed(3)).join(',')}:${level.toFixed(2)}:${strength}:${side}`;
  let material = shadeMaterials.get(key);
  if (!material) {
    material = new MeshStandardMaterial({
      name: 'Lamp shade',
      color,
      roughness: 0.7,
      metalness: 0,
      side,
      emissive: new Color().setRGB(...glow),
      emissiveIntensity: level * strength,
    });
    shadeMaterials.set(key, material);
  }
  return material;
}

/** Inside of an opaque pendant shade: painted white, lit by its bulb. */
const SHADE_INSIDE = '#f2eee6';

const pick = (material: Material, selected: boolean) =>
  selected ? highlighted(material) : material;

/** LED bars are only clicking aids: hidden in photoreal images. */
const useHideHelpers = () => useEditorStore((state) => state.rendering);

function useLightClick(id: string) {
  const selectItem = useEditorStore((state) => state.selectItem);
  return (event: ThreeEvent<MouseEvent>) => {
    // While placing something, the click is for the room (handled by the model).
    if (useEditorStore.getState().placing) return;
    event.stopPropagation();
    if (event.delta > 4 || isBusyDragging()) return;
    selectItem({ kind: 'light', id });
  };
}

/** The group every fixture lives in: named for the move handle, clickable. */
function FixtureGroup({
  light,
  rotationYDeg = 0,
  children,
}: {
  light: SceneLight;
  rotationYDeg?: number;
  children: ReactNode;
}) {
  const onClick = useLightClick(light.id);
  return (
    <group
      name={itemGroupName({ kind: 'light', id: light.id })}
      position={light.position}
      rotation-y={rotationYDeg * DEG}
      userData={{ itemRef: { kind: 'light', id: light.id } }}
      onClick={onClick}
    >
      {children}
    </group>
  );
}

/** A spotlight aimed along `direction` (local), with its own target. */
function Spot({
  position = [0, 0, 0],
  direction = [0, -1, 0],
  color,
  lumens,
  beamAngleDeg,
  level,
}: {
  position?: [number, number, number];
  direction?: [number, number, number];
  color: Color;
  lumens: number;
  beamAngleDeg: number;
  level: number;
}) {
  const [target] = useState(() => new Object3D());
  if (level <= 0) return null;
  return (
    <>
      <primitive
        object={target}
        position={[
          position[0] + direction[0],
          position[1] + direction[1],
          position[2] + direction[2],
        ]}
      />
      <spotLight
        position={position}
        target={target}
        color={color}
        intensity={spotIntensity(lumens, beamAngleDeg) * level}
        angle={(beamAngleDeg * Math.PI) / 360}
        penumbra={0.6}
        decay={2}
        distance={0}
      />
    </>
  );
}

interface ViewProps<T extends SceneLight> {
  light: T;
  level: number;
  selected: boolean;
}

function LightView({
  light,
  level,
  selected,
  ceilingY,
}: ViewProps<SceneLight> & { ceilingY: number }) {
  switch (light.type) {
    case 'ceiling':
      return <DownlightView light={light} level={level} selected={selected} />;
    case 'led':
      return <LedStripView light={light} level={level} selected={selected} />;
    case 'track':
      return <TrackView light={light} level={level} selected={selected} />;
    case 'pendant':
      return <PendantView light={light} level={level} selected={selected} ceilingY={ceilingY} />;
    case 'wall':
      return <WallLightView light={light} level={level} selected={selected} />;
    case 'lamp':
      return <LampView light={light} level={level} selected={selected} />;
  }
}

/** Recessed round / square downlight, or a surface spot (a can on the ceiling). */
function DownlightView({ light, level, selected }: ViewProps<CeilingLight>) {
  const rgb = lightRgb(light);
  const color = new Color().setRGB(...rgb);
  const lens = glowMaterial(rgb, level);
  const style = light.style ?? 'round';
  const lensY = style === 'surface' ? -0.121 : -0.0045;
  return (
    <FixtureGroup light={light}>
      {style === 'round' && (
        <>
          <mesh material={pick(metalWhite, selected)} position-y={-0.002}>
            <cylinderGeometry args={[0.05, 0.05, 0.004, 32]} />
          </mesh>
          <mesh material={lens} position-y={lensY} rotation-x={Math.PI / 2}>
            <circleGeometry args={[0.034, 32]} />
          </mesh>
        </>
      )}
      {style === 'square' && (
        <>
          <mesh material={pick(metalWhite, selected)} position-y={-0.002}>
            <boxGeometry args={[0.1, 0.004, 0.1]} />
          </mesh>
          <mesh material={lens} position-y={lensY} rotation-x={Math.PI / 2}>
            <planeGeometry args={[0.07, 0.07]} />
          </mesh>
        </>
      )}
      {style === 'surface' && (
        <>
          <mesh material={pick(metalWhite, selected)} position-y={-0.06} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 0.12, 24]} />
          </mesh>
          <mesh material={lens} position-y={lensY} rotation-x={Math.PI / 2}>
            <circleGeometry args={[0.03, 24]} />
          </mesh>
        </>
      )}
      <Spot
        position={[0, lensY - 0.002, 0]}
        color={color}
        lumens={light.lumens}
        beamAngleDeg={light.beamAngleDeg}
        level={level}
      />
    </FixtureGroup>
  );
}

/** A rail on the ceiling with spots along it, leaning by `tiltDeg` towards the rail's front. */
function TrackView({ light, level, selected }: ViewProps<TrackLight>) {
  const rgb = lightRgb(light);
  const color = new Color().setRGB(...rgb);
  const lens = glowMaterial(rgb, level);
  const tilt = light.tiltDeg * DEG;
  const direction: [number, number, number] = [0, -Math.cos(tilt), Math.sin(tilt)];
  const step = light.lengthM / light.spots;
  return (
    <FixtureGroup light={light} rotationYDeg={light.rotationYDeg}>
      <mesh material={pick(metalDark, selected)} position-y={-0.015}>
        <boxGeometry args={[light.lengthM, 0.03, 0.03]} />
      </mesh>
      {Array.from({ length: light.spots }, (_, i) => {
        const x = -light.lengthM / 2 + step / 2 + i * step;
        return (
          <group key={i} position={[x, -0.07, 0]} rotation-x={-tilt}>
            <mesh material={pick(metalDark, selected)} castShadow>
              <cylinderGeometry args={[0.03, 0.03, 0.09, 20]} />
            </mesh>
            <mesh material={lens} position-y={-0.046} rotation-x={Math.PI / 2}>
              <circleGeometry args={[0.024, 20]} />
            </mesh>
          </group>
        );
      })}
      {Array.from({ length: light.spots }, (_, i) => {
        const x = -light.lengthM / 2 + step / 2 + i * step;
        return (
          <Spot
            key={i}
            position={[x, -0.07 - 0.05 * Math.cos(tilt), 0.05 * Math.sin(tilt)]}
            direction={direction}
            color={color}
            lumens={light.lumens}
            beamAngleDeg={light.beamAngleDeg}
            level={level}
          />
        );
      })}
    </FixtureGroup>
  );
}

/** A pendant: cable up to the ceiling, a shade, and a bulb glowing inside. */
function PendantView({
  light,
  level,
  selected,
  ceilingY,
}: ViewProps<PendantLight> & { ceilingY: number }) {
  const rgb = lightRgb(light);
  const color = new Color().setRGB(...rgb);
  const height = shadeHeight(light);
  const radius = light.sizeM / 2;
  const cable = Math.max(0.01, ceilingY - light.position[1]);
  const bulbY = light.style === 'globe' ? -radius : -height * 0.7;
  // Dome and cone shades are opaque (dark outside, white inside) and send the light down;
  // a fabric drum glows and lets light out at the top too; an opal globe glows all over.
  const opaque = light.style === 'dome' || light.style === 'cone';
  const outside = pick(
    shadeMaterial(
      light.shade,
      rgb,
      level,
      light.style === 'globe' ? 1.6 : opaque ? 0 : 0.5,
      FrontSide,
    ),
    selected,
  );
  const inside = pick(
    shadeMaterial(opaque ? SHADE_INSIDE : light.shade, rgb, level, opaque ? 0.25 : 0.8, BackSide),
    selected,
  );
  const shadeMesh = (geometry: ReactNode, y: number) => (
    <>
      <mesh material={outside} position-y={y} castShadow>
        {geometry}
      </mesh>
      <mesh material={inside} position-y={y}>
        {geometry}
      </mesh>
    </>
  );

  return (
    <FixtureGroup light={light}>
      {/* Cable and ceiling cup */}
      <mesh material={pick(metalDark, selected)} position-y={cable / 2}>
        <cylinderGeometry args={[0.003, 0.003, cable, 8]} />
      </mesh>
      <mesh material={pick(metalDark, selected)} position-y={cable - 0.01}>
        <cylinderGeometry args={[0.05, 0.05, 0.02, 24]} />
      </mesh>
      {light.style === 'dome' &&
        shadeMesh(
          <sphereGeometry args={[radius, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />,
          -radius,
        )}
      {light.style === 'globe' && (
        <mesh material={outside} position-y={-radius}>
          <sphereGeometry args={[radius, 40, 24]} />
        </mesh>
      )}
      {light.style === 'cone' &&
        shadeMesh(<cylinderGeometry args={[0.03, radius, height, 40, 1, true]} />, -height / 2)}
      {light.style === 'drum' &&
        shadeMesh(<cylinderGeometry args={[radius, radius, height, 40, 1, true]} />, -height / 2)}
      {light.style !== 'globe' && (
        <mesh material={glowMaterial(rgb, level, '#fff8ee', 3)} position-y={bulbY}>
          <sphereGeometry args={[Math.min(0.04, radius * 0.3), 16, 12]} />
        </mesh>
      )}
      {opaque ? (
        <Spot
          position={[0, bulbY - 0.03, 0]}
          color={color}
          lumens={light.lumens}
          beamAngleDeg={light.style === 'dome' ? 120 : 90}
          level={level}
        />
      ) : (
        level > 0 && (
          <pointLight
            position={[0, light.style === 'globe' ? -radius : bulbY - 0.03, 0]}
            color={color}
            intensity={pointIntensity(light.lumens) * level}
            decay={2}
            distance={0}
          />
        )
      )}
    </FixtureGroup>
  );
}

/** A wall light: a small box with beams up and down, or a glowing sconce. */
function WallLightView({ light, level, selected }: ViewProps<WallLight>) {
  const rgb = lightRgb(light);
  const color = new Color().setRGB(...rgb);
  const glow = glowMaterial(rgb, level);
  return (
    <FixtureGroup light={light} rotationYDeg={light.rotationYDeg}>
      {light.style === 'updown' ? (
        <>
          <mesh material={pick(metalDark, selected)} castShadow>
            <boxGeometry args={[0.08, 0.16, 0.08]} />
          </mesh>
          <mesh material={glow} position-y={0.081} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.05, 0.05]} />
          </mesh>
          <mesh material={glow} position-y={-0.081} rotation-x={Math.PI / 2}>
            <planeGeometry args={[0.05, 0.05]} />
          </mesh>
          <Spot
            position={[0, 0.085, 0]}
            direction={[0, 1, 0.08]}
            color={color}
            lumens={light.lumens / 2}
            beamAngleDeg={50}
            level={level}
          />
          <Spot
            position={[0, -0.085, 0]}
            direction={[0, -1, 0.08]}
            color={color}
            lumens={light.lumens / 2}
            beamAngleDeg={50}
            level={level}
          />
        </>
      ) : (
        <>
          <mesh material={pick(metalDark, selected)} position-z={-0.035}>
            <boxGeometry args={[0.1, 0.12, 0.01]} />
          </mesh>
          <mesh
            material={pick(shadeMaterial('#f3ede2', rgb, level, 1.2), selected)}
            position-z={0.005}
          >
            <cylinderGeometry args={[0.07, 0.07, 0.22, 32, 1, true, -Math.PI / 2, Math.PI]} />
          </mesh>
          {level > 0 && (
            <pointLight
              position={[0, 0, 0.05]}
              color={color}
              intensity={pointIntensity(light.lumens) * level}
              decay={2}
              distance={0}
            />
          )}
        </>
      )}
    </FixtureGroup>
  );
}

/** A floor or table lamp with a fabric drum shade. */
function LampView({ light, level, selected }: ViewProps<LampLight>) {
  const rgb = lightRgb(light);
  const color = new Color().setRGB(...rgb);
  const shade = shadeMaterial(light.shade, rgb, level, 0.6);
  const floor = light.style === 'floor';
  const shadeY = floor ? 1.45 : 0.36;
  const shadeR = floor ? 0.22 : 0.14;
  const shadeH = floor ? 0.3 : 0.2;
  return (
    <FixtureGroup light={light}>
      {floor ? (
        <>
          <mesh material={pick(metalDark, selected)} position-y={0.01} castShadow receiveShadow>
            <cylinderGeometry args={[0.15, 0.15, 0.02, 32]} />
          </mesh>
          <mesh material={pick(metalDark, selected)} position-y={0.66} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 1.3, 12]} />
          </mesh>
        </>
      ) : (
        <mesh material={pick(metalWhite, selected)} position-y={0.13} castShadow receiveShadow>
          <cylinderGeometry args={[0.05, 0.08, 0.26, 32]} />
        </mesh>
      )}
      <mesh material={pick(shade, selected)} position-y={shadeY} castShadow>
        <cylinderGeometry args={[shadeR * 0.85, shadeR, shadeH, 40, 1, true]} />
      </mesh>
      {level > 0 && (
        <pointLight
          position={[0, shadeY - 0.02, 0]}
          color={color}
          intensity={pointIntensity(light.lumens) * level}
          decay={2}
          distance={0}
        />
      )}
    </FixtureGroup>
  );
}

/** An LED strip: a flat area light (down, or up for strips on top of units) and a thin bar to click. */
function LedStripView({ light, level, selected }: ViewProps<LedStrip>) {
  const onClick = useLightClick(light.id);
  const hideHelpers = useHideHelpers();
  const rgb = lightRgb(light);
  const color = new Color().setRGB(...rgb);
  const up = light.kind === 'top';
  return (
    <group
      name={itemGroupName({ kind: 'light', id: light.id })}
      position={light.position}
      rotation-y={light.rotationYDeg * DEG}
      userData={{ itemRef: { kind: 'light', id: light.id } }}
    >
      {level > 0 && (
        <rectAreaLight
          width={light.lengthM}
          height={LED_STRIP_WIDTH_M}
          color={color}
          intensity={ledIntensity(light) * level}
          rotation-x={up ? Math.PI / 2 : -Math.PI / 2}
        />
      )}
      <mesh onClick={onClick} visible={!hideHelpers}>
        <boxGeometry args={[light.lengthM, 0.006, 0.02]} />
        <meshBasicMaterial
          color={selected ? '#3b82f6' : level > 0 ? color : '#7a7a7a'}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

import { useEffect, useMemo } from 'react';
import {
  AlwaysStencilFunc,
  BackSide,
  BoxGeometry,
  Color,
  DoubleSide,
  EqualStencilFunc,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ReplaceStencilOp,
  SRGBColorSpace,
  SphereGeometry,
  TextureLoader,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CeilingFeature, OutsideScene, WallPanel, WindowItem } from '@dreamstudio/shared';
import { CEILING_LAYER_M, ceilingBoards, ceilingLayers, coveLines } from './ceilings';
import { isItem, useEditorStore } from './editorStore';
import { itemGroupName } from './ItemMover';
import { ledIntensity, LED_STRIP_WIDTH_M } from './lighting';
import { lightRgb, switchLevel } from './lightGroups';
import { highlighted, surfaceMaterial } from './materials';
import { addWorldUvs, type PartIndex } from './sceneModel';
import { applyWallCuts, restoreWalls } from './wallCuts';
import { panelBoards } from './wallPanels';
import { windowParts } from './windows';

const DEG = Math.PI / 180;
const IDENTITY = new Matrix4();

/** Boxes merged into one geometry, with texture coordinates in metres in its own frame. */
function boxesGeometry(
  boxes: { center: [number, number, number]; size: [number, number, number] }[],
) {
  const parts = boxes
    .filter((box) => box.size.every((value) => value > 0.0005))
    .map((box) => new BoxGeometry(...box.size).translate(...box.center));
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) return null;
  addWorldUvs({ geometry: merged, matrixWorld: IDENTITY });
  return merged;
}

const ghostMaterials = new WeakMap<Material, Material>();
/** See-through copy, for false ceilings while the real ceiling is hidden (Orbit). */
function ghost(material: Material): Material {
  let copy = ghostMaterials.get(material);
  if (!copy) {
    copy = material.clone();
    copy.transparent = true;
    copy.opacity = 0.35;
    copy.depthWrite = false;
    ghostMaterials.set(material, copy);
  }
  return copy;
}

const glassMaterial = new MeshStandardMaterial({
  name: 'Window glass',
  color: new Color('#dfeaf0'),
  roughness: 0.03,
  metalness: 0,
  transparent: true,
  opacity: 0.16,
  depthWrite: false,
});

/**
 * The view outside shows only through windows: each window's opening marks its pixels in the
 * stencil buffer (drawn first, invisible), and the outside sphere is drawn only on marked pixels.
 * Anything in front (frames, walls, cabinets) is drawn later and covers it as usual.
 */
const OUTSIDE_STENCIL = 1;
const windowMaskMaterial = new MeshBasicMaterial({
  name: 'Window opening mask',
  colorWrite: false,
  depthWrite: false,
  side: DoubleSide,
  stencilWrite: true,
  stencilRef: OUTSIDE_STENCIL,
  stencilFunc: AlwaysStencilFunc,
  stencilZPass: ReplaceStencilOp,
});
const WINDOW_MASK_ORDER = -2;
const OUTSIDE_VIEW_ORDER = -1;

interface RoomAdditionsProps {
  index: PartIndex;
  /** Is the room's ceiling shown (Walk mode, or switched on)? */
  ceilingShown: boolean;
  ceilingY: number;
}

/** False ceilings, windows (cut into the walls) and the view outside. */
export function RoomAdditions({ index, ceilingShown, ceilingY }: RoomAdditionsProps) {
  const ceilings = useEditorStore((state) => state.ceilings);
  const windows = useEditorStore((state) => state.windows);
  const wallPanels = useEditorStore((state) => state.wallPanels);
  const outsideView = useEditorStore((state) => state.outsideView);
  const selectedItem = useEditorStore((state) => state.selectedItem);
  const tool = useEditorStore((state) => state.tool);
  const rendering = useEditorStore((state) => state.rendering);

  // Openings in the walls follow the windows.
  useEffect(() => {
    applyWallCuts(index, windows);
  }, [index, windows]);
  useEffect(() => () => restoreWalls(index), [index]);

  const center = index.bounds.getCenter(new Vector3());
  // Far enough that the Orbit camera stays inside it.
  const radius = Math.max(60, index.bounds.getSize(new Vector3()).length() * 4);
  // Overlapping ceilings: each later one a hair lower and narrower (no flickering stripes).
  const layers = useMemo(() => ceilingLayers(ceilings), [ceilings]);

  return (
    <>
      {ceilings.map((ceiling, i) => {
        const selected = isItem(selectedItem, 'ceiling', ceiling.id);
        // From outside (ceiling hidden), false ceilings would block the view: show them
        // see-through while they are being edited, otherwise not at all.
        const editing = !rendering && (tool === 'ceiling' || selected);
        if (!ceilingShown && !editing) return null;
        return (
          <CeilingView
            key={ceiling.id}
            ceiling={ceiling}
            ceilingY={ceilingY}
            layer={layers[i] ?? 0}
            selected={selected && !rendering}
            seeThrough={!ceilingShown}
          />
        );
      })}
      {windows.map((window) => (
        <WindowView
          key={window.id}
          window={window}
          selected={isItem(selectedItem, 'window', window.id) && !rendering}
        />
      ))}
      {wallPanels.map((panel) => (
        <PanelView
          key={panel.id}
          panel={panel}
          selected={isItem(selectedItem, 'panel', panel.id) && !rendering}
        />
      ))}
      {outsideView.scene !== 'none' && (
        <OutsideBackdrop
          scene={outsideView.scene}
          rotationDeg={outsideView.rotationDeg}
          brightness={outsideView.brightness}
          center={[center.x, index.bounds.min.y + 1.6, center.z]}
          radius={radius}
        />
      )}
    </>
  );
}

function CeilingView({
  ceiling,
  ceilingY,
  layer,
  selected,
  seeThrough,
}: {
  ceiling: CeilingFeature;
  ceilingY: number;
  /** How many earlier ceilings it lies over (see `ceilingLayers`). */
  layer: number;
  selected: boolean;
  seeThrough: boolean;
}) {
  const library = useEditorStore((state) => state.library);
  // The "Cove lights" switch and dimmer.
  const level = useEditorStore((state) => switchLevel(state.lighting, 'cove'));
  const geometry = useMemo(
    () => boxesGeometry(ceilingBoards(ceiling)),
    // Rebuilt only when the shape changes (moving keeps it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      ceiling.template,
      ceiling.widthM,
      ceiling.depthM,
      ceiling.dropM,
      ceiling.borderM,
      ceiling.gapM,
    ],
  );
  useEffect(() => () => geometry?.dispose(), [geometry]);
  const base = surfaceMaterial(ceiling.surface, library);
  const material = seeThrough
    ? ghost(selected ? highlighted(base) : base)
    : selected
      ? highlighted(base)
      : base;
  const lines = seeThrough ? [] : coveLines(ceiling);
  const color = new Color().setRGB(...lightRgb(ceiling.coveLight));
  const inset = 2 * layer * CEILING_LAYER_M;

  return (
    <group
      name={itemGroupName({ kind: 'ceiling', id: ceiling.id })}
      position={[ceiling.center[0], ceilingY, ceiling.center[1]]}
      rotation={[0, ceiling.rotationYDeg * DEG, 0]}
      userData={{ itemRef: { kind: 'ceiling', id: ceiling.id } }}
    >
      <group
        position-y={-layer * CEILING_LAYER_M}
        scale={[
          Math.max(0.5, 1 - inset / ceiling.widthM),
          1,
          Math.max(0.5, 1 - inset / ceiling.depthM),
        ]}
      >
        {geometry && (
          <mesh geometry={geometry} material={material} castShadow={!seeThrough} receiveShadow />
        )}
        {lines.map((line, i) => (
          <group key={i} position={line.center} rotation={[0, line.rotationYDeg * DEG, 0]}>
            {/* Shines up onto the ceiling. */}
            {level > 0 && (
              <rectAreaLight
                width={line.lengthM}
                height={LED_STRIP_WIDTH_M}
                color={color}
                intensity={
                  ledIntensity({
                    lengthM: line.lengthM,
                    lumensPerM: ceiling.coveLight.lumensPerM,
                  }) * level
                }
                rotation-x={Math.PI / 2}
              />
            )}
            {/* The glowing strip. Live view only: in photoreal images it would box in the light
                (same size, same place) and the cove came out dark. */}
            <mesh raycast={() => null} userData={{ liveOnly: true }}>
              <boxGeometry args={[line.lengthM, 0.006, 0.012]} />
              <meshBasicMaterial color={level > 0 ? color : '#7a7a7a'} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function WindowView({ window, selected }: { window: WindowItem; selected: boolean }) {
  const library = useEditorStore((state) => state.library);
  const { frameGeometry, panes } = useMemo(() => {
    const parts = windowParts(window);
    return { frameGeometry: boxesGeometry(parts.bars), panes: parts.panes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [window.template, window.widthM, window.heightM, window.depthM, window.panes]);
  useEffect(() => () => frameGeometry?.dispose(), [frameGeometry]);
  const base = surfaceMaterial(window.frame, library);
  const frame = selected ? highlighted(base) : base;

  return (
    <group
      name={itemGroupName({ kind: 'window', id: window.id })}
      position={window.position}
      rotation={[0, window.rotationYDeg * DEG, 0]}
      userData={{ itemRef: { kind: 'window', id: window.id } }}
    >
      {frameGeometry && <mesh geometry={frameGeometry} material={frame} castShadow receiveShadow />}
      {/* Live view only (the path tracer skips it): where the outside view may show. */}
      <mesh
        material={windowMaskMaterial}
        renderOrder={WINDOW_MASK_ORDER}
        raycast={() => null}
        userData={{ liveOnly: true }}
      >
        <planeGeometry args={[window.widthM, window.heightM]} />
      </mesh>
      {panes.map((pane, i) => (
        <mesh key={i} position={pane.center} material={glassMaterial}>
          <planeGeometry args={pane.size} />
        </mesh>
      ))}
    </group>
  );
}

/** Dark felt behind wooden slats. */
const backingMaterial = new MeshStandardMaterial({
  name: 'Panel backing',
  color: new Color('#1f1f1f'),
  roughness: 0.95,
  metalness: 0,
});

function PanelView({ panel, selected }: { panel: WallPanel; selected: boolean }) {
  const library = useEditorStore((state) => state.library);
  const { boards, backing } = useMemo(() => {
    const parts = panelBoards(panel);
    return { boards: boxesGeometry(parts.boards), backing: boxesGeometry(parts.backing) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel.template, panel.widthM, panel.heightM]);
  useEffect(
    () => () => {
      boards?.dispose();
      backing?.dispose();
    },
    [boards, backing],
  );
  const base = surfaceMaterial(panel.surface, library);
  const material = selected ? highlighted(base) : base;

  return (
    <group
      name={itemGroupName({ kind: 'panel', id: panel.id })}
      position={panel.position}
      rotation={[0, panel.rotationYDeg * DEG, 0]}
      userData={{ itemRef: { kind: 'panel', id: panel.id } }}
    >
      {boards && <mesh geometry={boards} material={material} castShadow receiveShadow />}
      {backing && (
        <mesh
          geometry={backing}
          material={selected ? highlighted(backingMaterial) : backingMaterial}
          receiveShadow
        />
      )}
    </group>
  );
}

const textureLoader = new TextureLoader();
const backdropTextures = new Map<OutsideScene, Texture>();
function backdropTexture(scene: OutsideScene): Texture {
  let texture = backdropTextures.get(scene);
  if (!texture) {
    texture = textureLoader.load(`/outside/${scene}.jpg`);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    backdropTextures.set(scene, texture);
  }
  return texture;
}

/** Unit sphere seen from inside: texture coordinates mirrored so the panorama reads right. */
const backdropGeometry = (() => {
  const geometry = new SphereGeometry(1, 64, 32);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  return geometry;
})();

/**
 * The world outside: a large sphere around the room showing a panorama. It glows by itself,
 * so photoreal images get daylight through the windows too. In the live view and Quick videos
 * it is drawn only through window openings (stencil, see `windowMaskMaterial`), so the room's
 * usual background stays everywhere else.
 */
function OutsideBackdrop({
  scene,
  rotationDeg,
  brightness,
  center,
  radius,
}: {
  scene: OutsideScene;
  rotationDeg: number;
  brightness: number;
  center: [number, number, number];
  radius: number;
}) {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        name: 'Outside view',
        color: new Color('#000000'),
        roughness: 1,
        metalness: 0,
        side: BackSide,
        emissive: new Color('#ffffff'),
        // Set with the picture (below), so it never flashes white.
        emissiveIntensity: 0,
        depthWrite: false,
        // Only where a window opening marked the stencil (stencilWrite turns the test on).
        stencilWrite: true,
        stencilRef: OUTSIDE_STENCIL,
        stencilFunc: EqualStencilFunc,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    material.emissiveMap = backdropTexture(scene);
    material.emissiveIntensity = brightness;
    material.needsUpdate = true;
  }, [material, scene, brightness]);

  return (
    <mesh
      name="outside-view"
      geometry={backdropGeometry}
      material={material}
      position={center}
      rotation={[0, rotationDeg * DEG, 0]}
      scale={radius}
      raycast={() => null}
      renderOrder={OUTSIDE_VIEW_ORDER}
    />
  );
}

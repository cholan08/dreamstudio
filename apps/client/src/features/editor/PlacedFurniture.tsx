import { useGLTF } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react';
import {
  Box3,
  BoxGeometry,
  EdgesGeometry,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type Line,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type Points,
} from 'three';
import { clone as cloneWithSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { LibraryModel, PlacedObject } from '@dreamstudio/shared';
import { furnitureFileUrl } from '../../api/furniture';
import { litVersion, sharpenTextures } from '../furniture/litMaterials';
import { isItem, useEditorStore, type SlotInfo } from './editorStore';
import { endDrag, interaction } from './interaction';
import { itemGroupName } from './ItemMover';
import { surfaceMaterial } from './materials';
import { addWorldUvs, texturePreview } from './sceneModel';

const DEG = Math.PI / 180;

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

/** Name of a model's material slot (unnamed materials are numbered in file order). */
const slotName = (material: Material, index: number) => material.name || `Material ${index + 1}`;

/** All furniture placed in the room. */
export function PlacedFurniture() {
  const furniture = useEditorStore((state) => state.furniture);
  const library = useEditorStore((state) => state.furnitureLibrary);
  const selectedItem = useEditorStore((state) => state.selectedItem);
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
                selected={isItem(selectedItem, 'object', object.id)}
              />
            </Suspense>
          </SkipOnError>
        );
      })}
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
  const materialLibrary = useEditorStore((state) => state.library);
  const setModelSlots = useEditorStore((state) => state.setModelSlots);
  const dragFloor = useFloorDrag(object);

  // useGLTF caches the file: every placed copy needs its own object tree.
  const { copy, offset, size, slots } = useMemo(() => {
    const copy = cloneWithSkeleton(scene);
    copy.updateMatrixWorld(true);
    const slots = new Map<string, Material>();
    const lines: Object3D[] = [];
    copy.traverse((child) => {
      // Drawn edge lines (models imported before 2026-12-17): real furniture has no outlines.
      if ((child as Line).isLine || (child as Points).isPoints) {
        lines.push(child);
        return;
      }
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Texture coordinates in metres (the model's own space) for library materials.
      addWorldUvs(mesh);
      // "Unlit" parts (models imported before 2026-12-17) react to the room's light too.
      const list = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(litVersion);
      mesh.material = Array.isArray(mesh.material) ? list : list[0]!;
      mesh.userData.slotMaterials = list;
      for (const material of list) {
        sharpenTextures(material);
        // Materials are shared with the cached file, so every copy sees the same names.
        material.userData.slotName ??= slotName(material, slots.size);
        const name = material.userData.slotName as string;
        if (!slots.has(name)) slots.set(name, material);
      }
    });
    for (const line of lines) line.removeFromParent();
    const box = new Box3().setFromObject(copy);
    const center = box.getCenter(new Vector3());
    const extent = box.getSize(new Vector3());
    return {
      copy,
      offset: [-center.x, -box.min.y, -center.z] as [number, number, number],
      size: [extent.x, extent.y, extent.z] as [number, number, number],
      slots,
    };
  }, [scene]);

  // Tell the inspector which materials this model has.
  useEffect(() => {
    const list: SlotInfo[] = [...slots.entries()].map(([name, material]) => {
      const standard = material as MeshStandardMaterial;
      return {
        name,
        color: standard.color ? `#${standard.color.getHexString()}` : '#cccccc',
        previewUrl: texturePreview(standard.map?.image),
      };
    });
    setModelSlots(model.id, list);
  }, [slots, model.id, setModelSlots]);

  // The designer's look per material slot.
  useEffect(() => {
    copy.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      const originals = mesh.userData.slotMaterials as Material[] | undefined;
      if (!originals) return;
      const next = originals.map((material) => {
        const surface = object.materials?.[material.userData.slotName as string];
        return surface ? surfaceMaterial(surface, materialLibrary) : material;
      });
      mesh.material = next.length === 1 ? next[0]! : next;
    });
  }, [copy, object.materials, materialLibrary]);

  const outline = useMemo(
    () => new EdgesGeometry(new BoxGeometry(size[0] + 0.02, size[1] + 0.02, size[2] + 0.02)),
    [size],
  );
  useEffect(() => () => outline.dispose(), [outline]);
  const scale = object.scale ?? 1;

  return (
    <group
      name={itemGroupName({ kind: 'object', id: object.id })}
      position={object.position}
      rotation={[0, object.rotationYDeg * DEG, 0]}
      scale={scale}
      userData={{ itemRef: { kind: 'object', id: object.id }, placedObjectId: object.id }}
      onPointerDown={selected ? dragFloor : undefined}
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

/**
 * Drag the selected piece with the mouse: it slides over the floor (at its own height) and
 * follows the pointer. The camera keeps still meanwhile; the place is saved on release.
 */
function useFloorDrag(object: PlacedObject) {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const controls = useThree((state) => state.controls) as { enabled: boolean } | null;

  return (event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0 || interaction.gizmoHover || interaction.gizmoDragging) return;
    event.stopPropagation();
    const group = scene.getObjectByName(itemGroupName({ kind: 'object', id: object.id }));
    if (!group) return;
    const plane = new Plane(new Vector3(0, 1, 0), -object.position[1]);
    const raycaster = new Raycaster();
    const pointer = new Vector2();
    const hit = new Vector3();
    const rayTo = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      pointer.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      return raycaster.ray.intersectPlane(plane, hit) ? hit.clone() : null;
    };
    const start = rayTo(event.clientX, event.clientY);
    if (!start) return;
    const grab = new Vector3(object.position[0], object.position[1], object.position[2]).sub(start);
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;
    if (controls) controls.enabled = false;
    interaction.itemDragging = true;

    const onMove = (move: PointerEvent) => {
      if (!moved && Math.hypot(move.clientX - startX, move.clientY - startY) < 4) return;
      moved = true;
      const point = rayTo(move.clientX, move.clientY);
      if (point) group.position.set(point.x + grab.x, object.position[1], point.z + grab.z);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (controls) controls.enabled = true;
      endDrag();
      if (!moved) return;
      const { x, y, z } = group.position;
      useEditorStore.getState().updateObject(object.id, { position: [x, y, z] });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
}

/** The placed object (its ID) a clicked mesh belongs to, or null. */
export function furnitureIdOf(object: Object3D | null): string | null {
  for (let current = object; current; current = current.parent) {
    const id: unknown = current.userData.placedObjectId;
    if (typeof id === 'string') return id;
  }
  return null;
}

import { Color, DoubleSide, MeshStandardMaterial, type Material } from 'three';
import type { ColorFinish, LibraryMaterial, Surface } from '@dreamstudio/shared';
import { libraryMaterial } from './libraryMaterials';

/**
 * The three.js material for a surface we build (ceiling, window frame) or a furniture slot.
 * Library materials need texture coordinates in metres (UV set 1).
 */
export function surfaceMaterial(
  surface: Surface,
  library: Record<string, LibraryMaterial>,
): MeshStandardMaterial {
  if (surface.type === 'library') {
    const material = library[surface.materialId];
    if (material) return libraryMaterial(material);
    return colorMaterial('#d9d9d9', 'matte');
  }
  return colorMaterial(surface.color, surface.finish);
}

export const FINISHES: { id: ColorFinish; label: string; roughness: number }[] = [
  { id: 'matte', label: 'Matte', roughness: 0.85 },
  { id: 'satin', label: 'Satin', roughness: 0.5 },
  { id: 'gloss', label: 'Gloss', roughness: 0.15 },
];

/** Quick colours until the material library arrives (M3). */
export const COLOR_PRESETS: { name: string; color: string }[] = [
  { name: 'Pure white', color: '#f4f4f2' },
  { name: 'Warm white', color: '#efe9dc' },
  { name: 'Light grey', color: '#c9c9c6' },
  { name: 'Stone grey', color: '#8e8c87' },
  { name: 'Graphite', color: '#3e3f42' },
  { name: 'Black', color: '#1c1c1c' },
  { name: 'Navy', color: '#1f2f4a' },
  { name: 'Sage green', color: '#9aa894' },
  { name: 'Forest green', color: '#2f4a3a' },
  { name: 'Sand', color: '#d6c3a1' },
  { name: 'Light oak colour', color: '#c8a77a' },
  { name: 'Walnut colour', color: '#5d4130' },
];

export const colorName = (color: string): string =>
  COLOR_PRESETS.find((preset) => preset.color.toLowerCase() === color.toLowerCase())?.name ??
  color.toUpperCase();

export const finishLabel = (finish: ColorFinish): string =>
  FINISHES.find((item) => item.id === finish)?.label ?? finish;

const colorMaterials = new Map<string, MeshStandardMaterial>();

/** One shared material per colour + finish. */
export function colorMaterial(color: string, finish: ColorFinish): MeshStandardMaterial {
  const key = `${color.toLowerCase()}:${finish}`;
  let material = colorMaterials.get(key);
  if (!material) {
    material = new MeshStandardMaterial({
      name: `${colorName(color)} (${finishLabel(finish)})`,
      color: new Color(color),
      roughness: FINISHES.find((item) => item.id === finish)?.roughness ?? 0.5,
      metalness: 0,
      side: DoubleSide,
    });
    colorMaterials.set(key, material);
  }
  return material;
}

const highlightMaterials = new WeakMap<Material, Material>();

/** A blue-tinted copy of a material, shown on selected parts. */
export function highlighted(material: Material): Material {
  let copy = highlightMaterials.get(material);
  if (!copy) {
    copy = material.clone();
    if (copy instanceof MeshStandardMaterial) {
      copy.emissive = new Color('#2563eb');
      copy.emissiveIntensity = 0.45;
    }
    highlightMaterials.set(material, copy);
  }
  return copy;
}

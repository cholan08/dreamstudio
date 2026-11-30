import {
  Color,
  DoubleSide,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three';
import type { LibraryMaterial, TextureMapKind } from '@dreamstudio/shared';
import { materialMapUrl } from '../../api/materials';

const loader = new TextureLoader();
const materials = new Map<string, MeshStandardMaterial>();

/**
 * The three.js material for a library material, shared by all parts that use it.
 * Textures use UV set 1 — real-world texture coordinates in metres, added by
 * `addWorldUvs` — so one repeat covers exactly widthMm × heightMm.
 */
export function libraryMaterial(material: LibraryMaterial): MeshStandardMaterial {
  const key = `${material.id}:${material.updatedAt}`;
  const cached = materials.get(key);
  if (cached) return cached;

  const result = new MeshStandardMaterial({
    name: material.name,
    color: new Color(material.color),
    roughness: material.roughness,
    metalness: material.metalness,
    side: DoubleSide,
  });

  const texture = (kind: TextureMapKind): Texture => {
    const map = loader.load(materialMapUrl(material, kind));
    map.wrapS = RepeatWrapping;
    map.wrapT = RepeatWrapping;
    map.repeat.set(1000 / material.widthMm, 1000 / material.heightMm);
    map.channel = 1;
    map.anisotropy = 8;
    return map;
  };
  if (material.maps.color) {
    result.map = texture('color');
    result.map.colorSpace = SRGBColorSpace;
  }
  if (material.maps.normal) result.normalMap = texture('normal');
  // With a roughness map, the roughness value scales it (1 = use the map as is).
  if (material.maps.roughness) result.roughnessMap = texture('roughness');

  materials.set(key, result);
  return result;
}

import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  Texture,
  type Material,
} from 'three';
import { describe, expect, it } from 'vitest';
import {
  FURNITURE_ANISOTROPY,
  GLASS_ROUGHNESS,
  litVersion,
  phongRoughness,
  PLAIN_ROUGHNESS,
  sharpenTextures,
  toLitMaterial,
} from './litMaterials';
import { prepareForRooms } from './modelConvert';

const white = new Color(1, 1, 1);
const asStandard = (material: Material) => material as MeshStandardMaterial;

/** Two triangles; without normals unless asked. */
function quad(withNormals = false) {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0], 3),
  );
  if (withNormals) geometry.computeVertexNormals();
  return geometry;
}

describe('shine of old-style (Phong) materials', () => {
  it("gives plain surfaces a soft sheen when the file's highlight is faint", () => {
    // three.js's default Phong highlight is almost black: the file asked for no shine.
    expect(phongRoughness(30, new MeshPhongMaterial().specular)).toBeCloseTo(PLAIN_ROUGHNESS);
  });

  it('keeps the shine the file gives: a smaller highlight is smoother', () => {
    expect(phongRoughness(30, white)).toBeCloseTo(0.5, 2);
    expect(phongRoughness(100, white)).toBeCloseTo(0.37, 2);
    expect(phongRoughness(1000, white)).toBeCloseTo(0.21, 2);
    expect(phongRoughness(0, white)).toBe(1);
  });

  it('blends towards plain as the highlight fades', () => {
    const half = phongRoughness(1000, new Color(0.06, 0.06, 0.06));
    expect(half).toBeGreaterThan(phongRoughness(1000, white));
    expect(half).toBeLessThan(PLAIN_ROUGHNESS);
  });
});

describe('every furniture part reacts to the room light', () => {
  it('turns a shiny Phong part into a lit material with its colour, texture and shine', () => {
    const map = new Texture();
    const phong = new MeshPhongMaterial({
      name: 'Leather',
      color: 0x8a3b12,
      map,
      specular: 0xffffff,
      shininess: 100,
      side: DoubleSide,
    });
    const lit = asStandard(toLitMaterial(phong));
    expect(lit.isMeshStandardMaterial).toBe(true);
    expect(lit.name).toBe('Leather');
    expect(lit.color.getHex()).toBe(0x8a3b12);
    expect(lit.map).toBe(map);
    expect(lit.side).toBe(DoubleSide);
    expect(lit.metalness).toBe(0);
    expect(lit.roughness).toBeCloseTo(0.37, 2);
  });

  it('gives plain (Lambert) parts the soft sheen and keeps their glow', () => {
    const lambert = new MeshLambertMaterial({ color: 0x336699, emissive: 0x111111 });
    const lit = asStandard(toLitMaterial(lambert));
    expect(lit.roughness).toBe(PLAIN_ROUGHNESS);
    expect(lit.emissive.getHex()).toBe(0x111111);
  });

  it('makes "unlit" parts (flat stickers) react to the light', () => {
    const map = new Texture();
    const lit = asStandard(toLitMaterial(new MeshBasicMaterial({ color: 0xfff0dd, map })));
    expect(lit.isMeshStandardMaterial).toBe(true);
    expect(lit.color.getHex()).toBe(0xfff0dd);
    expect(lit.map).toBe(map);
    expect(lit.roughness).toBe(PLAIN_ROUGHNESS);
  });

  it('makes untextured see-through parts smooth like glass, but not textured ones (leaves)', () => {
    const glass = asStandard(
      toLitMaterial(new MeshLambertMaterial({ transparent: true, opacity: 0.35 })),
    );
    expect([glass.roughness, glass.transparent, glass.opacity]).toEqual([
      GLASS_ROUGHNESS,
      true,
      0.35,
    ]);
    const leaves = new MeshLambertMaterial({ transparent: true, opacity: 0.5, map: new Texture() });
    expect(asStandard(toLitMaterial(leaves)).roughness).toBe(PLAIN_ROUGHNESS);
  });

  it('leaves modern materials and lines alone, and converts each material once', () => {
    const modern = new MeshStandardMaterial({ roughness: 0.3, metalness: 1 });
    expect(toLitMaterial(modern)).toBe(modern);
    const line = new LineBasicMaterial();
    expect(toLitMaterial(line)).toBe(line);
    const basic = new MeshBasicMaterial();
    expect(litVersion(basic)).toBe(litVersion(basic));
    expect(litVersion(basic)).not.toBe(basic);
  });

  it('sharpens textures at slanted views, once', () => {
    const map = new Texture();
    const versionBefore = map.version;
    const material = new MeshStandardMaterial({ map });
    sharpenTextures(material);
    expect(map.anisotropy).toBe(FURNITURE_ANISOTROPY);
    expect(map.version).toBe(versionBefore + 1);
    sharpenTextures(material);
    expect(map.version).toBe(versionBefore + 1);
  });
});

describe('imported models made ready for rooms', () => {
  it('leaves out drawn edge lines, smooths parts without normals, keeps sharing', () => {
    const root = new Group();
    const shared = new MeshPhongMaterial({ name: 'Wood' });
    const noNormals = quad();
    const withNormals = quad(true);
    const a = new Mesh(noNormals, shared);
    const b = new Mesh(noNormals, shared);
    const c = new Mesh(withNormals, [shared, new MeshBasicMaterial()]);
    const edges = new LineSegments(quad(), new LineBasicMaterial());
    root.add(a, b, c, edges);

    prepareForRooms(root);

    expect(edges.parent).toBeNull();
    expect(root.children).toEqual([a, b, c]);
    expect(a.material).toBe(b.material); // still one material for both parts
    expect(asStandard(a.material as Material).isMeshStandardMaterial).toBe(true);
    expect((c.material as Material[])[0]).toBe(a.material);
    expect(asStandard((c.material as Material[])[1]!).isMeshStandardMaterial).toBe(true);
    expect(a.geometry.attributes.normal).toBeDefined();
    expect(a.geometry).toBe(b.geometry); // smoothed once, still shared
    expect(c.geometry).toBe(withNormals); // had normals: unchanged
  });
});

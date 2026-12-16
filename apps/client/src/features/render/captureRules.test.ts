import { BoxGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  OUTSIDE_VIEW_NAME,
  cameraIsIndoors,
  hideOutsideViewWhenOutdoors,
  letFixturesPassLight,
} from './captureRules';

const material = new MeshBasicMaterial();
const box = (size: [number, number, number], at: [number, number, number]) => {
  const mesh = new Mesh(new BoxGeometry(...size), material);
  mesh.position.set(...at);
  return mesh;
};
const shadowFlag = (mesh: Mesh) => (mesh as { visibleToShadowRays?: boolean }).visibleToShadowRays;

describe('letFixturesPassLight', () => {
  it('lets light pass through every part of a fixture, and puts it back', () => {
    const root = new Group();
    const fixture = new Group();
    fixture.userData = { itemRef: { kind: 'light', id: 'pendant-1' } };
    const shade = box([0.3, 0.2, 0.3], [0, 0, 0]);
    const nested = new Group();
    const bulb = box([0.05, 0.05, 0.05], [0, -0.1, 0]);
    nested.add(bulb);
    fixture.add(shade, nested);
    const cabinet = box([1, 1, 1], [0, 0, 0]);
    const chair = new Group();
    chair.userData = { itemRef: { kind: 'object', id: 'chair-1' } };
    const seat = box([0.5, 0.1, 0.5], [0, 0, 0]);
    chair.add(seat);
    root.add(fixture, cabinet, chair);

    const restore = letFixturesPassLight(root);
    expect(shadowFlag(shade)).toBe(false);
    expect(shadowFlag(bulb)).toBe(false);
    expect(shadowFlag(cabinet)).toBeUndefined();
    expect(shadowFlag(seat)).toBeUndefined();

    restore();
    expect(shadowFlag(shade)).toBeUndefined();
    expect(shadowFlag(bulb)).toBeUndefined();
  });
});

/** A 4 × 3 m room, 2.6 m high, walls marked like imported parts; `ceiling` on top or not. */
function room(ceiling: 'shown' | 'hidden' | 'none' | 'live-only') {
  const root = new Group();
  const wall = (size: [number, number, number], at: [number, number, number]) => {
    const mesh = box(size, at);
    mesh.userData = { kind: 'part', category: 'WALL' };
    return mesh;
  };
  root.add(
    wall([4.2, 2.6, 0.1], [0, 1.3, -1.55]),
    wall([4.2, 2.6, 0.1], [0, 1.3, 1.55]),
    wall([0.1, 2.6, 3], [-2.05, 1.3, 0]),
    wall([0.1, 2.6, 3], [2.05, 1.3, 0]),
  );
  if (ceiling !== 'none') {
    const top = box([4, 0.02, 3], [0, 2.6, 0]);
    top.visible = ceiling !== 'hidden';
    if (ceiling === 'live-only') top.userData = { liveOnly: true };
    root.add(top);
  }
  const outside = new Mesh(new SphereGeometry(1, 8, 8), material);
  outside.name = OUTSIDE_VIEW_NAME;
  outside.scale.setScalar(40);
  outside.raycast = () => {}; // like the live sphere: never hit by clicks
  root.add(outside);
  root.updateMatrixWorld(true);
  return { root, outside };
}

const inside = new Vector3(0.5, 1.6, 0.4);
const above = new Vector3(0, 6, 5); // an Orbit view

describe('the view outside in photoreal images', () => {
  it('stays when the camera is in a room with a ceiling (only openings show it)', () => {
    const { root, outside } = room('shown');
    expect(cameraIsIndoors(root, inside)).toBe(true);
    const restore = hideOutsideViewWhenOutdoors(root, inside);
    expect(outside.visible).toBe(true);
    restore();
  });

  it('is hidden from Orbit views and rooms without a ceiling, then shown again', () => {
    for (const [ceiling, camera] of [
      ['shown', above],
      ['hidden', inside],
      ['none', inside],
      ['live-only', inside],
    ] as const) {
      const { root, outside } = room(ceiling);
      expect(cameraIsIndoors(root, camera)).toBe(false);
      const restore = hideOutsideViewWhenOutdoors(root, camera);
      expect(outside.visible).toBe(false);
      restore();
      expect(outside.visible).toBe(true);
    }
  });

  it('counts only visible walls, and needs some', () => {
    const { root } = room('shown');
    for (const child of root.children) {
      if (child.userData.category === 'WALL') child.visible = false;
    }
    expect(cameraIsIndoors(root, inside)).toBe(false);
  });
});

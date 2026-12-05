import { beforeEach, describe, expect, it } from 'vitest';
import {
  ceilingBoards,
  ceilingCovers,
  ceilingLayers,
  ceilingToChange,
  coveLines,
  freeArea,
  makeCeiling,
  withTemplate,
} from './ceilings';
import { useEditorStore } from './editorStore';
import { makeWallPanel, panelBoards } from './wallPanels';
import { makeWindow, windowParts } from './windows';

const store = () => useEditorStore.getState();

describe('false ceilings', () => {
  const room = {
    min: [-3.262, 0, -1.739] as [number, number, number],
    max: [1.738, 2.7, 2.761] as [number, number, number],
  };

  it('board ceilings fill the room between the walls; slats cover a feature area', () => {
    const border = makeCeiling('border', [0, 0], room.min, room.max);
    expect(border.widthM).toBeCloseTo(4.996);
    expect(border.center[0]).toBeCloseTo(-0.762); // centred: the room is fully covered
    const slats = makeCeiling('slats', [-1, 0.5], room.min, room.max);
    expect(slats.widthM).toBeCloseTo(2.4);
    expect(slats.center).toEqual([-1, 0.5]);
  });

  it('a border ceiling hangs down to its drop, with a cove light behind the lip', () => {
    const border = makeCeiling('border', [0, 0], room.min, room.max);
    const lowest = Math.min(...ceilingBoards(border).map((b) => b.center[1] - b.size[1] / 2));
    expect(lowest).toBeCloseTo(-border.dropM);
    expect(coveLines(border)).toHaveLength(4);
    expect(coveLines({ ...border, coveLight: { ...border.coveLight, enabled: false } })).toEqual(
      [],
    );
  });

  it('slats are spaced across the width', () => {
    const slats = makeCeiling('slats', [0, 0], room.min, room.max);
    const boards = ceilingBoards(slats);
    expect(boards.length).toBe(
      Math.floor((slats.widthM + slats.gapM) / (slats.borderM + slats.gapM)),
    );
    expect(
      Math.max(...boards.map((b) => Math.abs(b.center[0]) + b.size[0] / 2)),
    ).toBeLessThanOrEqual(slats.widthM / 2 + 1e-9);
  });

  it('a template clicked on a ceiling changes that one instead of stacking a second', () => {
    const border = makeCeiling('border', [0, 0], room.min, room.max);
    const slats = makeCeiling('slats', [-1, 0.5], room.min, room.max);
    const ceilings = [border, slats];
    expect(ceilingToChange(ceilings, [-1, 0.5], 'tray')?.id).toBe(border.id);
    expect(ceilingToChange(ceilings, [-1, 0.5], 'slats')?.id).toBe(slats.id);
    // Slats beside the slats: a new feature under the board ceiling.
    expect(ceilingToChange(ceilings, [1.2, 2], 'slats')).toBeNull();
    // Outside every ceiling: a new one.
    expect(ceilingToChange(ceilings, [5, 5], 'flat')).toBeNull();
  });

  it('knows which points a turned ceiling covers', () => {
    const ceiling = {
      ...makeCeiling('flat', [0, 0], room.min, room.max),
      center: [0, 0] as [number, number],
      widthM: 4,
      depthM: 1,
      rotationYDeg: 90,
    };
    // A quarter turn: 4 m along z, 1 m along x.
    expect(ceilingCovers(ceiling, [0, 1.8])).toBe(true);
    expect(ceilingCovers(ceiling, [1.8, 0])).toBe(false);
  });

  it('changing the template keeps the place, size, turn and a chosen finish', () => {
    const border = {
      ...makeCeiling('border', [0, 0], room.min, room.max),
      rotationYDeg: 10,
      dropM: 0.25,
    };
    const tray = withTemplate(border, 'tray');
    expect(tray.id).toBe(border.id);
    expect(tray.template).toBe('tray');
    expect([tray.center, tray.widthM, tray.depthM, tray.rotationYDeg]).toEqual([
      border.center,
      border.widthM,
      border.depthM,
      10,
    ]);
    expect([tray.dropM, tray.borderM]).toEqual([0.3, 0.5]); // the tray's own shape
    // The template's own white becomes wood for slats; a chosen finish stays.
    const wood = makeCeiling('slats', [0, 0], room.min, room.max).surface;
    expect(withTemplate(border, 'slats').surface).toEqual(wood);
    const walnut = { type: 'color', color: '#5d4130', finish: 'matte' } as const;
    expect(withTemplate({ ...border, surface: walnut }, 'slats').surface).toEqual(walnut);
    // Cove light: switched off stays off from border to tray; a flat ceiling gets it on.
    const off = { ...border, coveLight: { ...border.coveLight, enabled: false } };
    expect(withTemplate(off, 'tray').coveLight.enabled).toBe(false);
    const flat = makeCeiling('flat', [0, 0], room.min, room.max);
    expect(withTemplate(flat, 'border').coveLight.enabled).toBe(true);
    expect(withTemplate(border, 'border')).toBe(border);
  });

  it('a new board ceiling fills the part of the room no other one covers', () => {
    const roomRect = { minX: -3.262, minZ: -1.739, maxX: 1.738, maxZ: 2.761 };
    // A tray over the left 2 m of the room.
    const tray = {
      ...makeCeiling('tray', [0, 0], room.min, room.max),
      center: [-2.262, 0.511] as [number, number],
      widthM: 2,
      depthM: 4.5,
    };
    const area = freeArea([0.5, 0.5], roomRect, [tray]);
    expect(area).toEqual({ ...roomRect, minX: -1.262 });
    const flat = makeCeiling(
      'flat',
      [0.5, 0.5],
      [area.minX, 0, area.minZ],
      [area.maxX, 0, area.maxZ],
    );
    expect(ceilingLayers([tray, flat])).toEqual([0, 0]); // side by side, not overlapping
    // Slats hang under a board ceiling: they take no room away. Nothing there: the whole room.
    const slats = makeCeiling('slats', [0.5, 0.5], room.min, room.max);
    expect(freeArea([0.5, 0.5], roomRect, [slats])).toEqual(roomRect);
    expect(freeArea([0.5, 0.5], roomRect, [])).toEqual(roomRect);
  });

  it('overlapping ceilings are drawn a hair apart, in the order they were added', () => {
    const border = makeCeiling('border', [0, 0], room.min, room.max);
    const tray = makeCeiling('tray', [0, 0], room.min, room.max);
    const slats = makeCeiling('slats', [-1, 0.5], room.min, room.max);
    expect(ceilingLayers([border, tray, slats])).toEqual([0, 1, 2]);
    expect(ceilingLayers([border, slats])).toEqual([0, 1]);
    expect(ceilingLayers([])).toEqual([]);
  });
});

describe('windows and wall panels', () => {
  it('a window sits in the middle of the wall, facing into the room', () => {
    // Wall face at z = 2.761, room towards −z.
    const window = makeWindow('casement', [0, 1, 2.761], [0, 0, -1], 0.15, 0);
    expect(window.position[2]).toBeCloseTo(2.836);
    expect(window.position[1]).toBeCloseTo(0.9 + 0.6); // sill 900 mm + half the height
    expect(Math.abs(window.rotationYDeg)).toBe(180);
    const { bars, panes } = windowParts(window);
    expect(panes).toHaveLength(2);
    expect(bars.some((bar) => bar.sill)).toBe(true);
  });

  it('a wall panel stands on the floor in front of the wall', () => {
    const panel = makeWallPanel('wainscot', [1, 1.4, -1.739], [0, 0, 1], 0);
    expect(panel.position[1]).toBeCloseTo(0.45); // 900 mm high, from the floor
    expect(panel.position[2]).toBeCloseTo(-1.738);
    expect(panelBoards(panel).boards.length).toBeGreaterThan(3);
    const slats = panelBoards({ ...panel, template: 'slats', widthM: 1.2 });
    expect(slats.backing).toHaveLength(1);
    expect(slats.boards.length).toBe(20);
  });

  it('panels are placed, copied along the wall and removed as undo steps', () => {
    store().load('import-1');
    store().addWallPanel(makeWallPanel('flat', [0, 1, 0], [0, 0, 1], 0));
    const id = store().wallPanels[0]!.id;
    store().duplicateItem({ kind: 'panel', id });
    expect(store().wallPanels).toHaveLength(2);
    expect(store().wallPanels[1]!.position[0]).toBeCloseTo(1.21); // 1.2 m wide + 1 cm
    store().removeItem({ kind: 'panel', id });
    expect(store().wallPanels).toHaveLength(1);
    store().undo();
    store().undo();
    expect(store().wallPanels).toHaveLength(1);
  });
});

describe('room items in the store', () => {
  beforeEach(() => store().load('import-1'));

  it('saves ceilings, windows and panels with the scene and loads them back', () => {
    store().addCeiling(makeCeiling('flat', [0, 0], [0, 0, 0], [4, 2.7, 4]));
    const loaded = useEditorStore.getState();
    expect(loaded.ceilings).toHaveLength(1);
    store().load('import-2', { ceilings: loaded.ceilings, wallPanels: [] });
    expect(store().ceilings).toHaveLength(1);
    expect(store().past).toHaveLength(0);
  });
});

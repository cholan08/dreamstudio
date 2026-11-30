import { describe, expect, it } from 'vitest';
import {
  extractDecorCodes,
  matchDecorCode,
  normalizeDecorCode,
  type LibraryMaterial,
  type MaterialAlias,
} from '@dreamstudio/shared';
import { combinedAliases, type ModelInfo, type PartInfo } from './editorStore';

describe('decor codes', () => {
  it('finds codes in Cabinet Vision material names and DXF layer names', () => {
    expect(extractDecorCodes('8355 Sf Leon Wood Light')).toEqual(['8355 SF']);
    expect(extractDecorCodes('18mm_-_6467_SF___16mm_MR___6467_SF')).toEqual(['6467 SF', '6467 SF']);
    expect(extractDecorCodes('27mm_-_5375_TRC___25mm_MR___5375_TRC')[0]).toBe('5375 TRC');
    expect(extractDecorCodes('0_8_X_22mm_-_3041_-_Banding')).toEqual(['3041']);
  });

  it('ignores thicknesses, hardware and plain names', () => {
    expect(extractDecorCodes('18mm_Hettich_minifix-CVI')).toEqual([]);
    expect(extractDecorCodes('Stellar Snow')).toEqual([]);
    expect(extractDecorCodes('16mm MR')).toEqual([]);
  });

  it('writes codes one way', () => {
    expect(normalizeDecorCode('6467sf')).toBe('6467 SF');
    expect(normalizeDecorCode(' 5375  trc ')).toBe('5375 TRC');
    expect(normalizeDecorCode('3041')).toBe('3041');
    expect(normalizeDecorCode('walnut')).toBeNull();
  });

  it('matches the same code first, then a unique decor number', () => {
    const library = [
      { id: 'sf', code: '6467 SF', archived: false },
      { id: 'hg', code: '6467 HG', archived: false },
      { id: 'plain', code: '5375', archived: false },
      { id: 'old', code: '3041', archived: true },
    ];
    expect(matchDecorCode('18mm_-_6467_SF___16mm_MR', library)).toBe('sf');
    expect(matchDecorCode('6467 TRC', library)).toBeUndefined(); // two 6467 finishes: unclear
    expect(matchDecorCode('27mm_-_5375_TRC', library)).toBe('plain');
    expect(matchDecorCode('0_8_X_22mm_-_3041_-_Banding', library)).toBeUndefined(); // archived
  });
});

const part = (key: string, sourceMaterialName: string): PartInfo => ({
  key,
  name: key,
  category: 'X',
  partId: null,
  hiddenByDefault: false,
  sourceMaterialId: null,
  sourceMaterialName,
  sizeMm: [1, 1, 1],
  boundsMin: [0, 0, 0],
  boundsMax: [1, 1, 1],
});
const model: ModelInfo = {
  parts: {
    a: part('a', '18mm_-_6467_SF___16mm_MR___6467_SF'),
    b: part('b', '8355 Sf Leon Wood Light'),
  },
  sourceMaterials: [],
  roomMin: [0, 0, 0],
  roomMax: [1, 1, 1],
  ceilingY: 1,
  floorY: 0,
};
const material = (id: string, code: string): LibraryMaterial => ({
  id,
  name: id,
  category: 'LAMINATE',
  code,
  brand: null,
  color: '#ffffff',
  roughness: 0.6,
  metalness: 0,
  widthMm: 1220,
  heightMm: 2440,
  maps: { color: false, normal: false, roughness: false },
  source: 'test',
  license: 'test',
  archived: false,
  updatedAt: '2026-11-30T00:00:00.000Z',
});

describe('combinedAliases', () => {
  const library = { m1: material('m1', '6467 SF'), m2: material('m2', '8355 SF') };

  it('gives parts the library material with their decor code', () => {
    const aliases = combinedAliases(model, library, {});
    // Keyed by the normalized Cabinet Vision name, like remembered choices.
    expect(aliases['18mm_-_6467_sf___16mm_mr___6467_sf']).toBe('m1');
    expect(Object.values(aliases).sort()).toEqual(['m1', 'm2']);
  });

  it('lets a remembered choice win over the code', () => {
    const remembered: MaterialAlias = {
      id: 'x',
      sourceName: '8355 sf leon wood light',
      materialId: 'm1',
      createdAt: '2026-11-30T00:00:00.000Z',
    };
    const aliases = combinedAliases(model, library, { [remembered.sourceName]: remembered });
    expect(aliases['8355 sf leon wood light']).toBe('m1');
  });
});

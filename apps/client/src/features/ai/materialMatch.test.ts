import { describe, expect, it } from 'vitest';
import type { LibraryMaterial, MaterialAlias, MaterialSuggestion } from '@dreamstudio/shared';
import { openHighRows, suggestionRows } from './materialMatch';

const material = (id: string, archived = false): LibraryMaterial => ({
  id,
  name: id,
  category: 'WOOD',
  code: null,
  brand: null,
  color: '#c8a070',
  roughness: 0.6,
  metalness: 0,
  widthMm: 1000,
  heightMm: 1000,
  maps: { color: false, normal: false, roughness: false },
  source: 'test',
  license: 'CC0',
  archived,
  updatedAt: '2026-12-01T00:00:00.000Z',
});
const library = { oak: material('oak'), walnut: material('walnut'), old: material('old', true) };
const suggestion = (
  sourceName: string,
  materialId: string | null,
  confidence: MaterialSuggestion['confidence'],
): MaterialSuggestion => ({ sourceName, materialId, confidence, reason: 'r' });
const alias = (sourceName: string, materialId: string): MaterialAlias => ({
  id: `alias-${sourceName}`,
  sourceName,
  materialId,
  createdAt: '2026-12-01T00:00:00.000Z',
});

describe('suggestionRows', () => {
  const rows = suggestionRows(
    [
      suggestion('No Match', null, 'low'),
      suggestion('Walnut Dark', 'walnut', 'medium'),
      suggestion('Leon Wood Light', 'oak', 'high'),
      suggestion('Archived One', 'old', 'high'),
    ],
    [
      {
        id: 'cv-1',
        name: 'leon wood  light',
        color: '#fff',
        previewUrl: 'data:x',
        transparent: false,
      },
    ],
    { 'walnut dark': alias('walnut dark', 'walnut') },
    library,
  );

  it('orders suggestions high → low, then rows without a usable match', () => {
    expect(rows.map((row) => row.sourceName)).toEqual([
      'Leon Wood Light',
      'Walnut Dark',
      'No Match',
      'Archived One',
    ]);
  });

  it('finds the design swatch by name and shows remembered choices', () => {
    expect(rows[0]!.design?.id).toBe('cv-1');
    expect(rows[1]!.remembered?.id).toBe('walnut');
  });

  it('drops suggestions that point to archived materials', () => {
    expect(rows[3]).toMatchObject({ suggested: null, confidence: 'low' });
  });

  it('accept-all takes only high suggestions that are not remembered yet', () => {
    expect(openHighRows(rows).map((row) => row.sourceName)).toEqual(['Leon Wood Light']);
  });
});

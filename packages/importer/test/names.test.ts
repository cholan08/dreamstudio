import { describe, expect, it } from 'vitest';
import { HIDDEN_BY_DEFAULT_CATEGORIES, parsePartName } from '../src/names.js';

describe('parsePartName', () => {
  it('reads category, part ID and type', () => {
    expect(parsePartName('N_WALL-Sh1234abcd_Wall_Wall_Room_1a')).toEqual({
      category: 'WALL',
      partId: 'Sh1234abcd',
      type: 'Wall',
    });
  });

  it('keeps underscores inside category codes', () => {
    expect(parsePartName('N_S_DSLAB-Sh00ff00_Door_Door_Room_3a').category).toBe('S_DSLAB');
    expect(parsePartName('N__HGCVBORE-Sh00ff00_Bore_Bore_Room_3a').category).toBe('_HGCVBORE');
  });

  it('returns UNKNOWN for other names', () => {
    expect(parsePartName('SomeOtherNode')).toEqual({
      category: 'UNKNOWN',
      partId: null,
      type: null,
    });
  });

  it('hides drill holes but keeps visible panels', () => {
    expect(HIDDEN_BY_DEFAULT_CATEGORIES.has('HOLE')).toBe(true);
    expect(HIDDEN_BY_DEFAULT_CATEGORIES.has('WALL')).toBe(false);
  });
});

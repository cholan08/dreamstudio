import { describe, expect, it } from 'vitest';
import { parseDecorFileName } from './bulkImport';

describe('parseDecorFileName', () => {
  it('reads code and name from common file name styles', () => {
    expect(parseDecorFileName('6467 SF - Walnut Natural.jpg')).toEqual({
      code: '6467 SF',
      name: 'Walnut Natural',
    });
    expect(parseDecorFileName('44722_FT_Rustic_Oak.png')).toEqual({
      code: '44722 FT',
      name: 'Rustic Oak',
    });
    expect(parseDecorFileName('5375trc.jpg')).toEqual({ code: '5375 TRC', name: '5375 TRC' });
  });

  it('keeps names without a code', () => {
    expect(parseDecorFileName('Calacatta Gold.jpg')).toEqual({
      code: null,
      name: 'Calacatta Gold',
    });
  });

  it('does not take a thickness for a code', () => {
    expect(parseDecorFileName('Oak 18mm.jpg')).toEqual({ code: null, name: 'Oak 18mm' });
  });
});

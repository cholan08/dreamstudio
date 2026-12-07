import { describe, expect, it } from 'vitest';
import { guessCategory, nameFromFile, suggestedScale } from './modelConvert';

describe('model import helpers', () => {
  it('makes readable names from file names', () => {
    expect(nameFromFile('Oak_Dining_Table.zip')).toBe('Oak Dining Table');
    expect(nameFromFile('models/modern-chair-01.dae')).toBe('Modern chair 01');
  });

  it('guesses the library category from the name', () => {
    expect(guessCategory('Oak Dining Table')).toBe('TABLE');
    expect(guessCategory('Bar stool')).toBe('SEATING');
    expect(guessCategory('Pendant lamp')).toBe('LIGHTING');
    expect(guessCategory('Monstera plant')).toBe('PLANT');
    expect(guessCategory('Something odd')).toBe('OTHER');
  });

  it('suggests a size correction for models not in metres', () => {
    expect(suggestedScale(1.2)).toBe(1); // a table in metres
    expect(suggestedScale(48)).toBe(0.0254); // inches
    expect(suggestedScale(180)).toBe(0.01); // centimetres
  });
});

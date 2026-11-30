import { describe, expect, it } from 'vitest';
import { brandTheme, DEFAULT_ACCENT, textOn } from './brandTheme';

describe('brand theme', () => {
  it('uses the default accent until the company picks a colour', () => {
    expect(brandTheme(null).accent).toBe(DEFAULT_ACCENT);
    expect(brandTheme('#1f2937').accent).toBe(DEFAULT_ACCENT); // database default = not chosen
    expect(brandTheme('#0f766e').accent).toBe('#0f766e');
  });

  it('keeps buttons readable on light pages and in the dark editor', () => {
    const black = brandTheme('#050505');
    expect(black.accent).toBe('#050505');
    expect(black.accentOnDark).not.toBe('#050505'); // lightened for the dark editor
    const pale = brandTheme('#fff5d6');
    expect(pale.accent).not.toBe('#fff5d6'); // darkened for light pages
  });

  it('picks the text colour with the higher contrast', () => {
    expect(textOn('#2563eb')).toBe('#ffffff');
    expect(textOn('#9097a0')).toBe('#111111');
    expect(textOn('#ffffff')).toBe('#111111');
  });
});

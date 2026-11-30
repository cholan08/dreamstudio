/** Fallback accent until the company sets its brand colour. */
export const DEFAULT_ACCENT = '#2563eb';

type Rgb = [number, number, number];

function parseHex(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1]!, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const toHex = ([r, g, b]: Rgb) =>
  '#' + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

/** Relative luminance (0 = black, 1 = white). */
export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Blends a colour toward another (amount 0–1). */
export function mix(hex: string, toward: string, amount: number): string {
  const a = parseHex(hex);
  const b = parseHex(toward);
  if (!a || !b) return hex;
  return toHex([0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * amount) as Rgb);
}

/** White or near-black text, whichever has the higher contrast on the colour (WCAG ratio). */
export function textOn(hex: string): string {
  const l = luminance(hex);
  const onWhite = 1.05 / (l + 0.05);
  const onDark = (l + 0.05) / (luminance('#111111') + 0.05);
  return onWhite >= onDark ? '#ffffff' : '#111111';
}

/** The colour new companies get in the database: treated as “not chosen yet”. */
const UNSET_BRAND_COLOR = '#1f2937';

export interface BrandTheme {
  accent: string;
  accentFg: string;
  accentOnDark: string;
  accentFgOnDark: string;
}

/**
 * Accent colours from the company's brand colour: very light brand colours are darkened for
 * light pages, very dark ones lightened for the dark editor, so buttons always stay readable.
 */
export function brandTheme(brandColor: string | null | undefined): BrandTheme {
  const chosen =
    brandColor && parseHex(brandColor) && brandColor.toLowerCase() !== UNSET_BRAND_COLOR;
  const base = chosen ? brandColor : DEFAULT_ACCENT;
  const light = luminance(base);
  const accent = light > 0.7 ? mix(base, '#000000', 0.45) : base;
  const accentOnDark = light < 0.06 ? mix(base, '#ffffff', 0.55) : base;
  return {
    accent,
    accentFg: textOn(accent),
    accentOnDark,
    accentFgOnDark: textOn(accentOnDark),
  };
}

/** Puts the brand colours on <html> as CSS variables (used by Tailwind's `accent` colours). */
export function applyBrandTheme(theme: BrandTheme, root: HTMLElement = document.documentElement) {
  root.style.setProperty('--color-accent', theme.accent);
  root.style.setProperty('--color-accent-fg', theme.accentFg);
  root.style.setProperty('--accent-on-dark', theme.accentOnDark);
  root.style.setProperty('--accent-fg-on-dark', theme.accentFgOnDark);
}

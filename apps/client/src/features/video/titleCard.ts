/** Company branding as used in videos (from company settings — data, not code). */
export interface Branding {
  name: string;
  brandColor: string;
  introText: string;
  outroText: string;
  logo: ImageBitmap | null;
}

/** White or near-black text, whichever reads better on the background colour. */
export function textColorOn(hex: string): string {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(value)) return '#ffffff';
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  return luminance > 0.4 ? '#111111' : '#ffffff';
}

/** Largest size of the logo inside a box, keeping its shape. */
export function fitInside(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/**
 * Intro or outro card: brand colour, logo (or company name), one line of text, and for the
 * intro the project name.
 */
export function drawTitleCard(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  branding: Branding,
  kind: 'intro' | 'outro',
  projectName = '',
): void {
  const unit = Math.min(width, height);
  const color = textColorOn(branding.brandColor);
  context.save();
  context.fillStyle = branding.brandColor;
  context.fillRect(0, 0, width, height);
  context.fillStyle = color;
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  let y = height * 0.45;
  if (branding.logo) {
    const size = fitInside(branding.logo.width, branding.logo.height, width * 0.4, height * 0.28);
    context.drawImage(
      branding.logo,
      (width - size.width) / 2,
      y - size.height / 2,
      size.width,
      size.height,
    );
    y += size.height / 2 + unit * 0.07;
  } else {
    context.font = `700 ${Math.round(unit * 0.09)}px ${FONT}`;
    context.fillText(branding.name, width / 2, y, width * 0.9);
    y += unit * 0.1;
  }

  const line = kind === 'intro' ? branding.introText : branding.outroText;
  if (line.trim()) {
    context.globalAlpha = 0.9;
    context.font = `500 ${Math.round(unit * 0.04)}px ${FONT}`;
    context.fillText(line.trim(), width / 2, y, width * 0.9);
    y += unit * 0.07;
  }
  if (kind === 'intro' && projectName.trim()) {
    context.globalAlpha = 0.75;
    context.font = `400 ${Math.round(unit * 0.035)}px ${FONT}`;
    context.fillText(projectName.trim(), width / 2, y, width * 0.9);
  }
  context.restore();
}

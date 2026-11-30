import { extractDecorCodes, normalizeDecorCode } from '@dreamstudio/shared';

/**
 * Decor code and name from an image file name, e.g.
 * "6467 SF - Walnut Natural.jpg" → { code: "6467 SF", name: "Walnut Natural" },
 * "44722_FT_Rustic_Oak.png" → { code: "44722 FT", name: "Rustic Oak" },
 * "Calacatta Gold.jpg" → { code: null, name: "Calacatta Gold" }.
 */
export function parseDecorFileName(fileName: string): { code: string | null; name: string } {
  const base = fileName
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const [first] = extractDecorCodes(base);
  if (!first) return { code: null, name: base || fileName };
  // Remove the code (as written in the file name) and the separators around it.
  const digits = first.split(' ')[0]!;
  const finish = first.split(' ')[1];
  const pattern = new RegExp(`${digits}\\s*${finish ? `${finish}\\b` : ''}`, 'i');
  const name = base
    .replace(pattern, ' ')
    .replace(/^[\s\-–—:,.]+|[\s\-–—:,.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { code: normalizeDecorCode(first), name: name || first };
}

/** Largest side of uploaded decor images; bigger scans are shrunk in the browser (speed). */
export const MAX_TEXTURE_SIDE = 2048;

/** Shrinks an image to MAX_TEXTURE_SIDE (JPEG) when it is larger; otherwise returns it as is. */
export async function shrinkImage(file: File, maxSide = MAX_TEXTURE_SIDE): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = maxSide / Math.max(bitmap.width, bitmap.height);
  if (scale >= 1) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9),
  );
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, '.jpg'), { type: 'image/jpeg' });
}

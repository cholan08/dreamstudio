/**
 * Supplier decor codes, e.g. "6467 SF" (decor 6467, finish SF). Cabinet Vision puts them in
 * material names ("8355 Sf Leon Wood Light") and DXF layer names
 * ("18mm_-_6467_SF___16mm_MR___6467_SF" = 18 mm board, 6467 SF on both faces).
 */

const CODE = /(?<![\d.])(\d{3,6})(?!\d)(?!\s*(?:mm|cm|x)\b)(?:\s*([A-Za-z]{1,4})\b)?/gi;

/** "6467 sf" / "6467SF" / "6467" → "6467 SF" / "6467". Returns null when there is no number. */
export function normalizeDecorCode(code: string): string | null {
  const match = /(\d{3,6})\s*([A-Za-z]{0,4})/.exec(code.trim());
  if (!match) return null;
  const finish = (match[2] ?? '').toUpperCase();
  return finish ? `${match[1]} ${finish}` : match[1]!;
}

/** All decor codes in a name, in order (first = the face decor). */
export function extractDecorCodes(name: string): string[] {
  const text = name.replace(/_/g, ' ');
  const codes: string[] = [];
  for (const match of text.matchAll(CODE)) {
    const finish = (match[2] ?? '').toUpperCase();
    codes.push(finish ? `${match[1]} ${finish}` : match[1]!);
  }
  return codes;
}

const digitsOf = (code: string) => code.split(' ')[0]!;

/**
 * The library material for a Cabinet Vision material / layer name, by decor code: the same
 * code and finish first, else the same decor number when exactly one material has it.
 * Archived materials are not used.
 */
export function matchDecorCode(
  sourceName: string,
  materials: { id: string; code: string | null; archived: boolean }[],
): string | undefined {
  const [code] = extractDecorCodes(sourceName);
  if (!code) return undefined;
  const active = materials.filter((material) => material.code && !material.archived);
  const exact = active.find((material) => material.code === code);
  if (exact) return exact.id;
  const sameNumber = active.filter((material) => digitsOf(material.code!) === digitsOf(code));
  return sameNumber.length === 1 ? sameNumber[0]!.id : undefined;
}

/**
 * Cabinet Vision names every part node like `N_<CATEGORY>-<partId>_<Type>_<Type>_Room_<n>`,
 * for example `N_WALL-Sh1234abcd_Wall_Wall_Room_1a` or `N__HGCVBORE-Sh1234abcd_…`.
 */
export interface PartName {
  /** Category code, e.g. `WALL`, `CT`, `S_DSLAB`, `_HGCVBORE`. `UNKNOWN` if the name has another shape. */
  category: string;
  /** Part ID, e.g. `Sh1234abcd`. */
  partId: string | null;
  /** Part type, e.g. `Wall`, `Appliance`. */
  type: string | null;
}

const NAME_PATTERN = /^N_(.+?)-([^_]+)(?:_([^_]+))?/;

export function parsePartName(name: string): PartName {
  const match = NAME_PATTERN.exec(name);
  if (!match) return { category: 'UNKNOWN', partId: null, type: null };
  return { category: match[1] ?? 'UNKNOWN', partId: match[2] ?? null, type: match[3] ?? null };
}

/**
 * Manufacturing detail that customers never see: drill holes, bores, dado grooves.
 * Hidden by default. Still to confirm visually with more samples — see docs/TECH-STACK.md §6.
 */
export const HIDDEN_BY_DEFAULT_CATEGORIES: ReadonlySet<string> = new Set([
  'HOLE',
  'HOLEMASTER',
  'HOLESLAVE',
  'LFVBORE',
  'LRVBORE',
  '_HGCVBORE',
  'UBDADO',
]);

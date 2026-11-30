import type { ImportReport } from '@dreamstudio/shared';

/**
 * Readable names for Cabinet Vision category codes whose meaning is clear from the data.
 * Other codes are shown as-is until confirmed with the client.
 */
const LABELS: Record<string, string> = {
  WALL: 'Walls',
  FLOOR: 'Floor',
  CEIL: 'Ceiling',
  GLASS: 'Glass',
  BRASS: 'Brass',
  CHROME: 'Chrome',
  WOOD: 'Wood',
  BNDIN: 'Edge banding',
  BNDEX: 'Edge banding',
  DBAND: 'Edge banding',
  HOLE: 'Drill holes',
  HOLEMASTER: 'Drill holes',
  HOLESLAVE: 'Drill holes',
  LFVBORE: 'Bores',
  LRVBORE: 'Bores',
  _HGCVBORE: 'Bores',
  UBDADO: 'Dado grooves',
};

export const categoryLabel = (code: string): string => LABELS[code] ?? code;

/** Also hidden when a model opens: the ceiling blocks the view from above. */
const HIDDEN_IN_VIEWER = new Set(['CEIL']);

export type CategoryVisibility = Record<string, boolean>;

export function defaultVisibility(report: ImportReport): CategoryVisibility {
  return Object.fromEntries(
    report.categories.map((category) => [
      category.code,
      !category.hiddenByDefault && !HIDDEN_IN_VIEWER.has(category.code),
    ]),
  );
}

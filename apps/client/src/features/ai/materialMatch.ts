import {
  normalizeSourceName,
  type AiMatchConfidence,
  type LibraryMaterial,
  type MaterialAlias,
  type MaterialSuggestion,
} from '@dreamstudio/shared';
import type { SourceMaterialInfo } from '../editor/editorStore';

/** One row of the "Match materials with AI" dialog. */
export interface SuggestionRow {
  sourceName: string;
  /** The design's own look (swatch), when the editor knows this material. */
  design: SourceMaterialInfo | null;
  /** AI's suggestion, if it is still in the library (archived ones are dropped). */
  suggested: LibraryMaterial | null;
  confidence: AiMatchConfidence;
  reason: string;
  /** The remembered choice for this name now (accepted here or earlier), if any. */
  remembered: LibraryMaterial | null;
}

const ORDER: Record<AiMatchConfidence, number> = { high: 0, medium: 1, low: 2 };

/**
 * Rows for the dialog: suggestions first (high → low), then materials without a match.
 * Pure (materialMatch.test.ts).
 */
export function suggestionRows(
  items: readonly MaterialSuggestion[],
  sourceMaterials: readonly SourceMaterialInfo[],
  aliasRecords: Readonly<Record<string, MaterialAlias>>,
  library: Readonly<Record<string, LibraryMaterial>>,
): SuggestionRow[] {
  const designByName = new Map<string, SourceMaterialInfo>();
  for (const material of sourceMaterials) {
    const key = normalizeSourceName(material.name);
    if (!designByName.has(key)) designByName.set(key, material);
  }
  const usable = (id: string | null | undefined) => {
    const material = id ? library[id] : undefined;
    return material && !material.archived ? material : null;
  };

  return items
    .map((item): SuggestionRow => {
      const key = normalizeSourceName(item.sourceName);
      const suggested = usable(item.materialId);
      return {
        sourceName: item.sourceName,
        design: designByName.get(key) ?? null,
        suggested,
        confidence: suggested ? item.confidence : 'low',
        reason: item.reason,
        remembered: usable(aliasRecords[key]?.materialId),
      };
    })
    .sort(
      (a, b) =>
        Number(!a.suggested) - Number(!b.suggested) || ORDER[a.confidence] - ORDER[b.confidence],
    );
}

/** High-confidence suggestions that are not remembered yet ("Accept all high"). */
export function openHighRows(rows: readonly SuggestionRow[]): SuggestionRow[] {
  return rows.filter(
    (row) => row.suggested && row.confidence === 'high' && row.remembered?.id !== row.suggested.id,
  );
}

import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  aiMatchConfidenceSchema,
  matchDecorCode,
  normalizeSourceName,
  type MaterialSuggestion,
} from '@dreamstudio/shared';

/**
 * AI material matching (Step A, docs/AI-PLAN.md): what is sent to Claude and how its answer is
 * read. Pure (tested in test/ai-material-match.test.ts).
 */

/** Most design materials per Claude call (each may carry a picture). */
export const MAX_SOURCES_PER_CALL = 40;
/** Pictures larger than this are not sent (the material is matched by name and colour). */
export const MAX_IMAGE_BYTES = 3_500_000;
/** Total picture bytes per call (the API allows 32 MB per request; base64 adds a third). */
export const MAX_BATCH_IMAGE_BYTES = 18_000_000;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

export const MATCH_INSTRUCTIONS = `You match the materials of a kitchen or interior design to a company's material library.

The design comes from Cabinet Vision (cabinet design software). Each design material has a name, a colour, and usually a small texture picture of the decor. Names often contain a supplier decor code (for example "6467 SF" or "8355 Sf"), a brand, a board build-up ("18mm", "MR"), and words for the decor or finish ("Leon Wood Light", "White Gloss").

The library lists the company's materials, one per line, each with a reference (M1, M2, ...).

For each design material (S1, S2, ...), choose the one library material a designer would use to show that surface in a photoreal presentation:
- The same decor code means that library material, with high confidence.
- Otherwise compare how the surface looks: kind of material (wood, laminate, stone, tile, metal, glass, paint, fabric), colour, grain or pattern, and finish. Use both the name and the picture.
- If nothing in the library is a reasonable stand-in, answer null. A wrong match is worse than none.

Confidence: "high" = the same decor (same code, or clearly the same pattern and colour); "medium" = a similar look a designer would accept; "low" = only a rough stand-in.
Reason: one short sentence of at most 15 words that a designer understands, for example "Same decor code 6467 SF." or "Light oak grain, close in colour."

Answer for every design material exactly once, and use only references from the lists.`;

/** A library material as listed for Claude. */
export interface LibraryEntry {
  id: string;
  name: string;
  code: string | null;
  brand: string | null;
  category: string;
  color: string;
  roughness: number;
  metalness: number;
  updatedAt: Date;
}

/** The library as text with short references (stable order, so the prompt can be cached). */
export function libraryText(library: readonly LibraryEntry[]): {
  text: string;
  refToId: Map<string, string>;
} {
  const sorted = [...library].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const refToId = new Map<string, string>();
  const lines = sorted.map((material, index) => {
    const ref = `M${index + 1}`;
    refToId.set(ref, material.id);
    return [
      ref,
      material.name,
      material.code ? `code ${material.code}` : 'no code',
      material.brand ?? 'no brand',
      material.category,
      material.color,
      `roughness ${material.roughness.toFixed(2)}`,
      `metalness ${material.metalness.toFixed(2)}`,
    ].join(' | ');
  });
  const text = [
    'Library materials (ref | name | decor code | brand | category | colour | roughness | metalness):',
    ...lines,
  ].join('\n');
  return { text, refToId };
}

/** Changes when a library material is added, edited or archived (suggestions are then stale). */
export function libraryHash(library: readonly Pick<LibraryEntry, 'id' | 'updatedAt'>[]): string {
  const key = library
    .map((material) => `${material.id}:${material.updatedAt.toISOString()}`)
    .sort()
    .join('\n');
  return createHash('sha1').update(key).digest('hex');
}

export interface DesignMaterialInput {
  id: string;
  name: string;
  color: string;
  texture: { bytes: Uint8Array; mimeType: string } | null;
}

/** A design material to match: one per name (remembered choices are saved per name). */
export interface SourceToMatch {
  sourceName: string;
  color: string;
  /** Parts using it (from the import report), 0 when unknown. */
  parts: number;
  image: { mediaType: ImageType; bytes: Uint8Array } | null;
}

/** Only pictures Claude can read, and not too large. */
export function usableImage(texture: DesignMaterialInput['texture']): SourceToMatch['image'] {
  if (!texture || texture.bytes.byteLength === 0 || texture.bytes.byteLength > MAX_IMAGE_BYTES) {
    return null;
  }
  const mediaType = IMAGE_TYPES.find((type) => type === texture.mimeType);
  return mediaType ? { mediaType, bytes: texture.bytes } : null;
}

/**
 * The design materials to send: one per name, in the design's order. Unless `all`, materials
 * that already show a library material (remembered choice or decor code) are skipped.
 */
export function pickSources(input: {
  design: readonly DesignMaterialInput[];
  partsById: ReadonlyMap<string, number>;
  rememberedNames: ReadonlySet<string>;
  library: { id: string; code: string | null; archived: boolean }[];
  all: boolean;
}): { sources: SourceToMatch[]; skipped: number } {
  const groups = new Map<string, DesignMaterialInput[]>();
  for (const material of input.design) {
    const key = normalizeSourceName(material.name);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(material);
    else groups.set(key, [material]);
  }

  const sources: SourceToMatch[] = [];
  let skipped = 0;
  for (const [key, group] of groups) {
    const name = group[0]!.name;
    const matched =
      input.rememberedNames.has(key) || matchDecorCode(name, input.library) !== undefined;
    if (matched && !input.all) {
      skipped += 1;
      continue;
    }
    sources.push({
      sourceName: name.trim(),
      color: group[0]!.color,
      parts: group.reduce((sum, material) => sum + (input.partsById.get(material.id) ?? 0), 0),
      image:
        group.map((material) => usableImage(material.texture)).find((image) => image !== null) ??
        null,
    });
  }
  return { sources, skipped };
}

/** Splits the materials into calls (count and picture bytes per call are limited). */
export function toBatches(
  sources: readonly SourceToMatch[],
  maxCount = MAX_SOURCES_PER_CALL,
  maxImageBytes = MAX_BATCH_IMAGE_BYTES,
): SourceToMatch[][] {
  const batches: SourceToMatch[][] = [];
  let current: SourceToMatch[] = [];
  let bytes = 0;
  for (const source of sources) {
    const size = source.image?.bytes.byteLength ?? 0;
    if (current.length > 0 && (current.length >= maxCount || bytes + size > maxImageBytes)) {
      batches.push(current);
      current = [];
      bytes = 0;
    }
    current.push(source);
    bytes += size;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

export type MatchContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: ImageType; data: string } };

/** The user message: a line per design material (S1, S2, …), each followed by its picture. */
export function batchContent(batch: readonly SourceToMatch[]): MatchContentBlock[] {
  const blocks: MatchContentBlock[] = [
    {
      type: 'text',
      text: `Design materials to match (${batch.length}). Each line is followed by its texture picture when there is one.`,
    },
  ];
  batch.forEach((source, index) => {
    const usage =
      source.parts > 0 ? `, used on ${source.parts} part${source.parts === 1 ? '' : 's'}` : '';
    blocks.push({
      type: 'text',
      text: `S${index + 1}: name "${source.sourceName}", colour ${source.color}${usage}${source.image ? '' : ', no picture'}`,
    });
    if (source.image) {
      blocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: source.image.mediaType,
          data: Buffer.from(source.image.bytes).toString('base64'),
        },
      });
    }
  });
  return blocks;
}

/** Claude's answer (structured output). Kept flat: structured outputs accept simple schemas. */
export const matchAnswerSchema = z.object({
  suggestions: z.array(
    z.object({
      source: z.string(),
      material: z.string().nullable(),
      confidence: aiMatchConfidenceSchema,
      reason: z.string(),
    }),
  ),
});
export type MatchAnswer = z.infer<typeof matchAnswerSchema>;

const NO_MATCH = 'No suitable material in the library.';

/** Maps the answer's references back to names and library ids; every material gets one row. */
export function toSuggestions(
  answer: MatchAnswer,
  batch: readonly SourceToMatch[],
  refToId: ReadonlyMap<string, string>,
): MaterialSuggestion[] {
  return batch.map((source, index) => {
    const ref = `S${index + 1}`;
    const item = answer.suggestions.find((suggestion) => suggestion.source.trim() === ref);
    const materialId = item?.material ? (refToId.get(item.material.trim()) ?? null) : null;
    if (!item || !materialId) {
      return {
        sourceName: source.sourceName,
        materialId: null,
        confidence: 'low',
        reason: item && !item.material ? cleanReason(item.reason) || NO_MATCH : NO_MATCH,
      };
    }
    return {
      sourceName: source.sourceName,
      materialId,
      confidence: item.confidence,
      reason: cleanReason(item.reason),
    };
  });
}

const cleanReason = (reason: string) => reason.replace(/\s+/g, ' ').trim().slice(0, 200);

/** What is stored on the import (the GET route adds `stale`). */
export const storedSuggestionsSchema = z.object({
  createdAt: z.string(),
  libraryHash: z.string(),
  skipped: z.number(),
  items: z.array(
    z.object({
      sourceName: z.string(),
      materialId: z.string().nullable(),
      confidence: aiMatchConfidenceSchema,
      reason: z.string(),
    }),
  ),
});
export type StoredSuggestions = z.infer<typeof storedSuggestionsSchema>;

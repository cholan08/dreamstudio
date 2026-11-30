import { z } from 'zod';

export const materialCategorySchema = z.enum([
  'WOOD',
  'LAMINATE',
  'STONE',
  'TILE',
  'METAL',
  'GLASS',
  'PAINT',
  'FABRIC',
  'OTHER',
]);
export type MaterialCategory = z.infer<typeof materialCategorySchema>;

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
  WOOD: 'Wood',
  LAMINATE: 'Laminate',
  STONE: 'Stone',
  TILE: 'Tile',
  METAL: 'Metal',
  GLASS: 'Glass',
  PAINT: 'Paint',
  FABRIC: 'Fabric',
  OTHER: 'Other',
};

/** Texture images a library material can have. */
export const textureMapKindSchema = z.enum(['color', 'normal', 'roughness']);
export type TextureMapKind = z.infer<typeof textureMapKindSchema>;
export const TEXTURE_MAP_KINDS = textureMapKindSchema.options;

/** Image types accepted for texture maps. */
export const ACCEPTED_TEXTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid colour.');

/** Settings of a library material, as sent by the Materials page (multipart field `data`). */
export const materialInputSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'The name is too long.'),
  category: materialCategorySchema,
  /** Supplier decor code, e.g. "6467 SF" (normalized when saved); empty = none. */
  code: z.string().trim().max(40).default(''),
  /** Supplier brand, e.g. "Merino". */
  brand: z.string().trim().max(80).default(''),
  color: hexColor,
  roughness: z.number().min(0).max(1),
  metalness: z.number().min(0).max(1),
  /** Real-world size of one texture repeat. */
  widthMm: z.number().int().min(10, 'At least 10 mm.').max(10000, 'At most 10 m.'),
  heightMm: z.number().int().min(10, 'At least 10 mm.').max(10000, 'At most 10 m.'),
  /** Where it came from, e.g. "ambientCG Wood049" or "Photo by our studio". */
  source: z.string().trim().min(1, 'Enter where the material comes from.').max(200),
  /** e.g. "CC0", "Purchased (Poliigon licence)". Required by our licensing rule. */
  license: z.string().trim().min(1, 'Enter the licence.').max(200),
  archived: z.boolean().default(false),
  /** Texture maps to delete (when editing). */
  removeMaps: z.array(textureMapKindSchema).default([]),
});
export type MaterialInput = z.infer<typeof materialInputSchema>;

/** A material of the company's library. */
export const libraryMaterialSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: materialCategorySchema,
  code: z.string().nullable(),
  brand: z.string().nullable(),
  color: z.string(),
  roughness: z.number(),
  metalness: z.number(),
  widthMm: z.number().int(),
  heightMm: z.number().int(),
  /** Which texture maps exist (served at `/api/materials/:id/maps/:kind`). */
  maps: z.object({ color: z.boolean(), normal: z.boolean(), roughness: z.boolean() }),
  source: z.string(),
  license: z.string(),
  archived: z.boolean(),
  updatedAt: z.string(),
});
export type LibraryMaterial = z.infer<typeof libraryMaterialSchema>;

/**
 * A remembered choice: parts whose Cabinet Vision material has this name
 * show this library material automatically, in every project.
 */
export const materialAliasSchema = z.object({
  id: z.string(),
  sourceName: z.string(),
  materialId: z.string(),
  createdAt: z.string(),
});
export type MaterialAlias = z.infer<typeof materialAliasSchema>;

export const saveAliasRequestSchema = z.object({
  sourceName: z.string().trim().min(1).max(300),
  materialId: z.string().uuid(),
});
export type SaveAliasRequest = z.infer<typeof saveAliasRequestSchema>;

/** "  8355 Sf  Leon Wood Light " → "8355 sf leon wood light" (how aliases are matched). */
export function normalizeSourceName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

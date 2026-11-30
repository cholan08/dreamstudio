import { z } from 'zod';

export const modelCategorySchema = z.enum([
  'SEATING',
  'TABLE',
  'STORAGE',
  'BED',
  'LIGHTING',
  'APPLIANCE',
  'DECOR',
  'PLANT',
  'KITCHENWARE',
  'OTHER',
]);
export type ModelCategory = z.infer<typeof modelCategorySchema>;

export const MODEL_CATEGORY_LABELS: Record<ModelCategory, string> = {
  SEATING: 'Seating',
  TABLE: 'Tables',
  STORAGE: 'Storage',
  BED: 'Beds',
  LIGHTING: 'Lamps',
  APPLIANCE: 'Appliances',
  DECOR: 'Decor',
  PLANT: 'Plants',
  KITCHENWARE: 'Kitchenware',
  OTHER: 'Other',
};

/** Thumbnail image types accepted for furniture models. */
export const ACCEPTED_THUMBNAIL_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Settings of a furniture model, as sent by the Furniture page (multipart field `data`). */
export const modelInputSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'The name is too long.'),
  category: modelCategorySchema,
  /** Where it came from, e.g. "Poly Haven ArmChair_01" or "Supplier X". */
  source: z.string().trim().min(1, 'Enter where the model comes from.').max(200),
  /** e.g. "CC0", "Purchased (licence name)". Required by our licensing rule. */
  license: z.string().trim().min(1, 'Enter the licence.').max(200),
  archived: z.boolean().default(false),
});
export type ModelInput = z.infer<typeof modelInputSchema>;

/** A 3D model (furniture, decor) of the company's library. The GLB is in metres. */
export const libraryModelSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: modelCategorySchema,
  /** Width × height × depth in mm, measured from the file (null if it could not be read). */
  sizeMm: z.tuple([z.number(), z.number(), z.number()]).nullable(),
  hasThumbnail: z.boolean(),
  source: z.string(),
  license: z.string(),
  archived: z.boolean(),
  updatedAt: z.string(),
});
export type LibraryModel = z.infer<typeof libraryModelSchema>;

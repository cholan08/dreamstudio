import { z } from 'zod';

/**
 * AI features (Phase 2, docs/AI-PLAN.md). Every call goes through the server, is recorded with
 * its cost (no prompts, replies or file names), and stops when the company's monthly limit is
 * reached.
 */
export const AI_FEATURES = [
  'MATERIAL_MATCH',
  'ASSISTANT',
  'UPSCALE',
  'MATERIAL_FROM_PHOTO',
  'MODEL_FROM_PHOTO',
] as const;
export const aiFeatureSchema = z.enum(AI_FEATURES);
export type AiFeature = z.infer<typeof aiFeatureSchema>;

export const AI_FEATURE_LABELS: Record<AiFeature, string> = {
  MATERIAL_MATCH: 'Material matching',
  ASSISTANT: 'Design assistant',
  UPSCALE: '4K upscaling',
  MATERIAL_FROM_PHOTO: 'Material from a photo',
  MODEL_FROM_PHOTO: '3D model from a photo',
};

export const aiCallStatusSchema = z.enum(['OK', 'REFUSED', 'ERROR']);
export type AiCallStatus = z.infer<typeof aiCallStatusSchema>;

/** Highest monthly limit an admin can set, in US dollars. */
export const MAX_AI_MONTHLY_LIMIT_USD = 1000;

/** `PUT /api/ai/settings` — admins. */
export const aiSettingsInputSchema = z.object({
  enabled: z.boolean(),
  monthlyLimitUsd: z
    .number({ error: 'Enter the monthly limit in US dollars.' })
    .min(0, 'The monthly limit cannot be negative.')
    .max(
      MAX_AI_MONTHLY_LIMIT_USD,
      `The monthly limit can be at most $${MAX_AI_MONTHLY_LIMIT_USD}.`,
    ),
});
export type AiSettingsInput = z.infer<typeof aiSettingsInputSchema>;

/** A month of AI use, e.g. "2026-12" (calendar month in India time). */
export const aiMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month like 2026-12.');

/** `GET /api/ai/status` — everyone (buttons show whether AI can be used now). */
export const aiStatusSchema = z.object({
  /** Company switch (admins turn it off on the Company page). */
  enabled: z.boolean(),
  /** Which AI services have their keys set on the server. */
  configured: z.object({
    /** Claude (Anthropic): material matching, design assistant. */
    claude: z.boolean(),
    /** fal.ai: upscaling, material and 3D model from a photo. */
    images: z.boolean(),
  }),
  month: aiMonthSchema,
  usedUsd: z.number(),
  limitUsd: z.number(),
  /** On, but this month's limit is reached: AI buttons wait until the next month. */
  paused: z.boolean(),
  /** Set while a local test mode answers instead of Claude, e.g. "Grok (grok-4.7), local test only". */
  testMode: z.string().nullable().default(null),
  /** When the next month starts (ISO time). */
  resetsAt: z.string(),
});
export type AiStatus = z.infer<typeof aiStatusSchema>;

/** `GET /api/ai/usage?month=` — admins. */
export const aiUsageSummarySchema = z.object({
  month: aiMonthSchema,
  totalUsd: z.number(),
  calls: z.number(),
  byFeature: z.array(
    z.object({ feature: aiFeatureSchema, calls: z.number(), costUsd: z.number() }),
  ),
  /** Latest calls of the month, newest first. */
  recent: z.array(
    z.object({
      id: z.string(),
      createdAt: z.string(),
      userName: z.string().nullable(),
      feature: aiFeatureSchema,
      model: z.string(),
      costUsd: z.number(),
      status: aiCallStatusSchema,
    }),
  ),
});
export type AiUsageSummary = z.infer<typeof aiUsageSummarySchema>;

// --- Step A: AI material matching -------------------------------------------------------------

/** high = the same decor; medium = a similar look; low = only a rough stand-in. */
export const aiMatchConfidenceSchema = z.enum(['high', 'medium', 'low']);
export type AiMatchConfidence = z.infer<typeof aiMatchConfidenceSchema>;

/** One suggestion: a Cabinet Vision material of the design → a library material (or none). */
export const materialSuggestionSchema = z.object({
  /** The material's name in the design (remembered choices are saved under it). */
  sourceName: z.string(),
  /** Suggested library material, or null when nothing in the library fits. */
  materialId: z.string().nullable(),
  confidence: aiMatchConfidenceSchema,
  /** One short sentence for the designer. */
  reason: z.string(),
});
export type MaterialSuggestion = z.infer<typeof materialSuggestionSchema>;

/** `GET / POST /api/imports/:importId/ai/material-suggestions` */
export const materialSuggestionsSchema = z.object({
  createdAt: z.string(),
  /** The library changed since: suggestions may miss new materials. */
  stale: z.boolean(),
  /** Design materials not sent because they already had a remembered choice or decor-code match. */
  skipped: z.number(),
  items: z.array(materialSuggestionSchema),
});
export type MaterialSuggestions = z.infer<typeof materialSuggestionsSchema>;

export const materialSuggestionsResponseSchema = z.object({
  result: materialSuggestionsSchema.nullable(),
});

/** `POST …/material-suggestions` — `all`: also check materials that already have a match. */
export const runMaterialMatchSchema = z.object({ all: z.boolean().default(false) });
export type RunMaterialMatch = z.infer<typeof runMaterialMatchSchema>;

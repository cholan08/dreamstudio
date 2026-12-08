import { z } from 'zod';
import { lightGroupSchema, lightingMoodSchema } from './lighting.js';
import { ceilingTemplateSchema, colorFinishSchema, outsideSceneSchema } from './room.js';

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

// --- Step B: design assistant -----------------------------------------------------------------

/**
 * What a material command changes: the designer's selection, or one of the ready-made groups of
 * the Select tool (`selectionGroups.ts` in the client uses the same ids).
 */
export const ASSISTANT_TARGETS = [
  'selection',
  'base-units',
  'upper-units',
  'tall-units',
  'base-doors',
  'upper-doors',
  'tall-doors',
  'base-body',
  'upper-body',
  'handles',
  'countertops',
  'appliances',
  'walls',
  'floor',
  'ceiling',
] as const;
export const assistantTargetSchema = z.enum(ASSISTANT_TARGETS);
export type AssistantTarget = z.infer<typeof assistantTargetSchema>;

/** What the assistant can do (each runs an existing editor action). */
export const ASSISTANT_ACTIONS = [
  'material',
  'colour',
  'resetMaterial',
  'mood',
  'switch',
  'lightRoom',
  'cabinetLights',
  'ceiling',
  'outsideView',
  'placeFurniture',
] as const;
export const assistantActionSchema = z.enum(ASSISTANT_ACTIONS);
export type AssistantAction = z.infer<typeof assistantActionSchema>;

/** LED strips for every fitting cabinet: under / above wall units, inside, toe-kick. */
export const cabinetLightKindSchema = z.enum(['under', 'top', 'inside', 'toe']);

/** Most commands per answer (more are dropped). */
export const MAX_ASSISTANT_COMMANDS = 20;
export const MAX_ASSISTANT_MESSAGE = 1000;
/** Earlier turns sent with a message, as plain text. */
export const MAX_ASSISTANT_RECENT = 6;

/**
 * One change, as the server returns it (library references already turned into IDs). A flat
 * object: only the fields of its action are set, the rest are null.
 */
export const assistantCommandSchema = z.object({
  action: assistantActionSchema,
  /** material, colour, resetMaterial */
  target: assistantTargetSchema.nullable(),
  /** material: library material ID */
  materialId: z.string().nullable(),
  /** colour */
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullable(),
  finish: colorFinishSchema.nullable(),
  /** mood */
  mood: lightingMoodSchema.nullable(),
  /** switch: group, on / off, dimmer 0–1 */
  group: lightGroupSchema.nullable(),
  on: z.boolean().nullable(),
  dim: z.number().min(0).max(1).nullable(),
  /** cabinetLights */
  cabinetLights: cabinetLightKindSchema.nullable(),
  /** ceiling */
  ceiling: ceilingTemplateSchema.nullable(),
  /** outsideView */
  outsideScene: outsideSceneSchema.nullable(),
  /** placeFurniture: furniture library model ID */
  modelId: z.string().nullable(),
});
export type AssistantCommand = z.infer<typeof assistantCommandSchema>;

/**
 * The room as the assistant sees it, made in the browser (`features/ai/sceneSummary.ts`). Only
 * names, counts and current looks: no file names, no customer data.
 */
export const assistantSceneSchema = z.object({
  /** Inside of the room, width × height × depth in metres. */
  roomSizeM: z.tuple([z.number(), z.number(), z.number()]).nullable(),
  units: z.object({
    base: z.number().int().min(0),
    upper: z.number().int().min(0),
    tall: z.number().int().min(0),
    appliances: z.number().int().min(0),
  }),
  groups: z
    .array(
      z.object({
        id: assistantTargetSchema,
        label: z.string().max(80),
        parts: z.number().int().min(0),
        /** What most of its parts show now, e.g. "Oak Natural (library)" or "colour #ffffff gloss". */
        material: z.string().max(160),
      }),
    )
    .max(ASSISTANT_TARGETS.length),
  selection: z.object({
    parts: z.number().int().min(0),
    /** e.g. "3 cabinets", or "nothing selected". */
    description: z.string().max(200),
  }),
  lighting: z.object({
    mood: lightingMoodSchema.nullable(),
    sunOn: z.boolean(),
    switches: z
      .array(
        z.object({
          group: lightGroupSchema,
          lights: z.number().int().min(0),
          on: z.boolean(),
          dimPercent: z.number().min(0).max(100),
        }),
      )
      .max(lightGroupSchema.options.length),
  }),
  ceilings: z.array(ceilingTemplateSchema).max(50),
  windows: z.number().int().min(0),
  wallPanels: z.number().int().min(0),
  outsideView: outsideSceneSchema,
  furniture: z.array(z.string().max(80)).max(100),
});
export type AssistantScene = z.infer<typeof assistantSceneSchema>;

export const assistantTurnSchema = z.object({
  role: z.enum(['designer', 'assistant']),
  text: z.string().max(2000),
});
export type AssistantTurn = z.infer<typeof assistantTurnSchema>;

/** `POST /api/ai/assistant` */
export const assistantRequestSchema = z.object({
  importId: z.string().uuid(),
  message: z
    .string()
    .trim()
    .min(1, 'Type what you would like to change.')
    .max(MAX_ASSISTANT_MESSAGE, `Keep it under ${MAX_ASSISTANT_MESSAGE} characters.`),
  recent: z.array(assistantTurnSchema).max(MAX_ASSISTANT_RECENT),
  scene: assistantSceneSchema,
});
export type AssistantRequest = z.infer<typeof assistantRequestSchema>;

export const assistantResponseSchema = z.object({
  /** Short answer for the designer. */
  reply: z.string(),
  commands: z.array(assistantCommandSchema).max(MAX_ASSISTANT_COMMANDS),
  /** Commands left out because they named something that is not in the libraries. */
  dropped: z.number().int().min(0),
});
export type AssistantResponse = z.infer<typeof assistantResponseSchema>;

// --- Step C: 4K upscaling (fal.ai, non-generative) -------------------------------------------------

/** fal endpoint: Topaz "precision" = classic upscaling that stays true to the source pixels. */
export const UPSCALE_ENDPOINT = 'topaz/upscale/image/precision';
/** fal's price: $0.08 per started 24 megapixels of output (fal model page, checked 2026-12-09). */
export const UPSCALE_USD_PER_24_MP = 0.08;
/** The short side of a 4K image (3840 × 2160). */
export const UPSCALE_SHORT_SIDE = 2160;

/**
 * The 4K size for an image: factor = 2160 ÷ its short side, sides rounded to even numbers.
 * Null when the image is already 4K or larger (or the factor would be above fal's 4×).
 */
export function upscaleTarget(
  width: number,
  height: number,
): { factor: number; width: number; height: number } | null {
  const short = Math.min(width, height);
  if (short <= 0 || short >= UPSCALE_SHORT_SIDE) return null;
  const factor = UPSCALE_SHORT_SIDE / short;
  if (factor > 4) return null;
  const even = (value: number) => Math.round(value / 2) * 2;
  return { factor, width: even(width * factor), height: even(height * factor) };
}

/** What fal charges for an output of this size, in US dollars. */
export function upscaleCostUsd(outputWidth: number, outputHeight: number): number {
  const megapixels = (outputWidth * outputHeight) / 1_000_000;
  return Math.max(1, Math.ceil(megapixels / 24)) * UPSCALE_USD_PER_24_MP;
}

export const aiJobStatusSchema = z.enum(['QUEUED', 'RUNNING', 'SAVING', 'DONE', 'FAILED']);
export type AiJobStatus = z.infer<typeof aiJobStatusSchema>;

/** A longer AI task (4K upscaling), as the browser sees it while polling. */
export const aiJobSchema = z.object({
  id: z.string(),
  feature: aiFeatureSchema,
  status: aiJobStatusSchema,
  /** The image it works on (upscaling). */
  sourceId: z.string().nullable(),
  /** The new image when done. */
  resultId: z.string().nullable(),
  /** Short message for the designer when it failed. */
  error: z.string().nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type AiJob = z.infer<typeof aiJobSchema>;

export const isOpenAiJob = (job: Pick<AiJob, 'status'>) =>
  job.status === 'QUEUED' || job.status === 'RUNNING' || job.status === 'SAVING';

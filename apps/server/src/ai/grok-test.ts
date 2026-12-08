import { z, type ZodType } from 'zod';
import { readStructured, type StructuredOutcome } from './claude-response';
import { roundUsd } from './pricing';

/**
 * LOCAL TEST MODE ONLY: sends the Claude features (material matching…) to Grok (xAI) while the
 * developer has no Claude key. The product uses Claude; this switch is ignored on Railway and in
 * production. Never use it with client designs — the client agreed to Anthropic and fal.ai, not
 * xAI. Pure (tested in test/ai-grok-test.test.ts).
 *
 * xAI Responses API (docs.grok.com): POST https://api.x.ai/v1/responses, `instructions` = system
 * prompt, `input` = messages with `input_text` / `input_image` parts, structured output through
 * `text.format` (json_schema), `reasoning.effort`, usage with `cost_in_nano_usd`.
 */
export const GROK_URL = 'https://api.x.ai/v1/responses';
export const DEFAULT_GROK_MODEL = 'grok-4.7';
/** grok-4.7 per million tokens (docs.grok.com, 2026-12), used when the API gives no cost. */
export const GROK_RATES = { input: 2, cachedInput: 0.5, output: 6 };

export interface GrokTestMode {
  enabled: boolean;
  model: string;
}

/** On only with AI_TEST_PROVIDER=grok + XAI_API_KEY, and never on Railway or in production. */
export function grokTestMode(env: NodeJS.ProcessEnv = process.env): GrokTestMode {
  const model = env.XAI_MODEL?.trim() || DEFAULT_GROK_MODEL;
  const hosted =
    env.NODE_ENV === 'production' ||
    Boolean(env.RAILWAY_ENVIRONMENT_NAME || env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID);
  const enabled =
    env.AI_TEST_PROVIDER?.trim().toLowerCase() === 'grok' &&
    Boolean(env.XAI_API_KEY?.trim()) &&
    !hosted;
  return { enabled, model };
}

/** Our request blocks (Anthropic shape: text and base64 images). */
export type RequestBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } };

/** Picture types Grok reads (no GIF). */
const GROK_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

type GrokPart = { type: 'input_text'; text: string } | { type: 'input_image'; image_url: string };

export function toGrokRequest(input: {
  model: string;
  system: readonly { text: string }[];
  content: string | readonly RequestBlock[];
  schema: ZodType;
  effort: 'low' | 'medium' | 'high';
  maxOutputTokens: number;
}) {
  const blocks: readonly RequestBlock[] =
    typeof input.content === 'string' ? [{ type: 'text', text: input.content }] : input.content;
  const parts = blocks.flatMap((block): GrokPart[] => {
    if (block.type === 'text') return [{ type: 'input_text', text: block.text }];
    if (!GROK_IMAGE_TYPES.has(block.source.media_type)) return [];
    return [
      {
        type: 'input_image',
        image_url: `data:${block.source.media_type};base64,${block.source.data}`,
      },
    ];
  });
  const { $schema: _ignored, ...schema } = z.toJSONSchema(input.schema) as Record<string, unknown>;
  return {
    model: input.model,
    // Test calls are not kept by xAI for later retrieval.
    store: false,
    instructions: input.system.map((block) => block.text).join('\n\n'),
    input: [{ role: 'user' as const, content: parts }],
    text: { format: { type: 'json_schema' as const, name: 'answer', schema, strict: true } },
    reasoning: { effort: input.effort },
    max_output_tokens: input.maxOutputTokens,
  };
}

interface GrokUsage {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { cached_tokens?: number };
  cost_in_nano_usd?: number;
}

export interface GrokReply {
  status?: string;
  model?: string;
  output?: { type?: string; content?: { type?: string; text?: string }[] }[];
  usage?: GrokUsage;
}

/** The answer text (all output_text parts of message items). */
export function grokText(reply: GrokReply): string {
  return (reply.output ?? [])
    .filter((item) => item.type === 'message')
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === 'output_text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
}

/** Same outcome rules as Claude: `incomplete` = cut off; JSON checked again with zod. */
export function readGrokStructured<T>(reply: GrokReply, schema: ZodType<T>): StructuredOutcome<T> {
  return readStructured(
    {
      stop_reason: reply.status === 'incomplete' ? 'max_tokens' : 'end_turn',
      content: [{ type: 'text', text: grokText(reply) }],
    },
    schema,
  );
}

export interface GrokCost {
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
}

/** xAI's own cost when it sends one, else from the grok-4.7 rates. */
export function grokCost(usage: GrokUsage | undefined): GrokCost {
  const inputTokens = usage?.input_tokens ?? 0;
  const outputTokens = usage?.output_tokens ?? 0;
  const cacheReadTokens = usage?.input_tokens_details?.cached_tokens ?? 0;
  const fromRates =
    ((inputTokens - cacheReadTokens) * GROK_RATES.input +
      cacheReadTokens * GROK_RATES.cachedInput +
      outputTokens * GROK_RATES.output) /
    1_000_000;
  const reported = usage?.cost_in_nano_usd;
  return {
    costUsd: roundUsd(typeof reported === 'number' && reported >= 0 ? reported / 1e9 : fromRates),
    inputTokens,
    outputTokens,
    cacheReadTokens,
  };
}

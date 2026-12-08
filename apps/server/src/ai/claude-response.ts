import type { ZodType } from 'zod';

/** The parts of a Claude response that decide what to do with it. Pure (test/ai-claude-response.test.ts). */
export interface ClaudeReply {
  stop_reason: string | null;
  content: readonly { type: string; text?: string }[];
}

export type StructuredOutcome<T> =
  | { kind: 'ok'; value: T }
  /** Claude declined (safety); the whole fallback chain declined too. */
  | { kind: 'refused' }
  /** The answer hit max_tokens and is cut off. */
  | { kind: 'truncated' }
  /** No readable JSON that matches the schema. */
  | { kind: 'invalid' };

/**
 * Reads a structured-output answer: the JSON is in the last text block (thinking blocks and
 * fallback markers come before it). Validated again with zod — never trust the shape blindly.
 */
export function readStructured<T>(reply: ClaudeReply, schema: ZodType<T>): StructuredOutcome<T> {
  if (reply.stop_reason === 'refusal') return { kind: 'refused' };
  if (reply.stop_reason === 'max_tokens') return { kind: 'truncated' };
  const text = [...reply.content].reverse().find((block) => block.type === 'text')?.text;
  if (!text) return { kind: 'invalid' };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { kind: 'invalid' };
  }
  const result = schema.safeParse(json);
  return result.success ? { kind: 'ok', value: result.data } : { kind: 'invalid' };
}

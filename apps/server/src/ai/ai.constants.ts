import type { AiFeature } from '@dreamstudio/shared';
import { grokTestMode } from './grok-test';

/** Claude model for every AI feature (docs/AI-PLAN.md). Thinking is always on for it: depth is set with effort. */
export const AI_MODEL = 'claude-opus-5-5';

/** Effort per Claude feature (`medium` is the model's default; `low` is faster and cheaper). */
export const AI_EFFORT: Partial<Record<AiFeature, 'low' | 'medium' | 'high'>> = {
  MATERIAL_MATCH: 'medium',
  ASSISTANT: 'medium',
};

/** On a policy decline, the API retries on a suitable fallback model inside the same call. */
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/** Longest wait for one Claude answer (the browser waits for the request meanwhile). */
export const CLAUDE_TIMEOUT_MS = 3 * 60_000;

export type AiService = 'claude' | 'images';

/**
 * Which AI services can answer (Railway variables / apps/server/.env). Never logs values.
 * `claude` is also true in the local Grok test mode (grok-test.ts).
 */
export function aiConfigured(): Record<AiService, boolean> {
  return {
    claude: Boolean(process.env.ANTHROPIC_API_KEY?.trim()) || grokTestMode().enabled,
    images: Boolean(process.env.FAL_KEY?.trim()),
  };
}

/** Shown in the app while the local Grok test mode answers instead of Claude (else null). */
export function aiTestModeLabel(): string | null {
  const mode = grokTestMode();
  return mode.enabled ? `Grok (${mode.model}), local test only` : null;
}

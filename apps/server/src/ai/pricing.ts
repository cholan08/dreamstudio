/**
 * What an AI call cost, in US dollars. Pure (tested in test/ai-pricing.test.ts).
 *
 * Claude prices per million tokens, from Anthropic's price list (checked 2026-12). Cache writes
 * use the 5-minute cache (1.25 × input). When a refusal fallback runs, the API reports every
 * attempt in `usage.iterations`, each billed at its own model's rates.
 */
export interface ClaudeRates {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

const rates = (input: number, output: number, cacheRead = input / 10): ClaudeRates => ({
  input,
  output,
  cacheRead,
  cacheWrite: input * 1.25,
});

export const CLAUDE_RATES: Record<string, ClaudeRates> = {
  'claude-opus-5-5': rates(4, 20, 0.2),
  'claude-opus-5': rates(5, 25),
  'claude-opus-4-8': rates(5, 25),
  'claude-opus-4-7': rates(5, 25),
  'claude-opus-4-6': rates(5, 25),
  'claude-fable-5-2': rates(8, 40, 0.2),
  'claude-fable-5-1': rates(10, 50),
  'claude-fable-5': rates(10, 50),
  'claude-sonnet-5-5': rates(2, 10, 0.1),
  'claude-sonnet-5': rates(2, 10),
  'claude-sonnet-4-6': rates(3, 15),
  'claude-haiku-5-5': rates(0.1, 0.5),
  'claude-haiku-4-5': rates(1, 5),
};

/** Used for a model missing from the table: the highest rates, so the limit is never undercounted. */
const FALLBACK_RATES = rates(10, 50);

/** The token fields of Claude's `usage` (and of each entry in `usage.iterations`). */
export interface ClaudeTokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  /** Set on iteration entries: the model that ran that attempt. */
  model?: string | null;
}

export interface ClaudeUsage extends ClaudeTokenUsage {
  iterations?: readonly (Partial<ClaudeTokenUsage> & { type?: string })[] | null;
}

export interface ClaudeCost {
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** Models that were not in the price table (priced at the highest rates). */
  unknownModels: string[];
}

function ratesFor(model: string): ClaudeRates | undefined {
  // Some responses name a dated snapshot ("claude-x-20260101"): match the base name too.
  return CLAUDE_RATES[model] ?? CLAUDE_RATES[model.replace(/-\d{8}$/, '')];
}

export function claudeCost(responseModel: string, usage: ClaudeUsage): ClaudeCost {
  const attempts: ClaudeTokenUsage[] =
    usage.iterations && usage.iterations.length > 0
      ? usage.iterations
          .filter((entry) => typeof entry.input_tokens === 'number')
          .map((entry) => ({
            input_tokens: entry.input_tokens ?? 0,
            output_tokens: entry.output_tokens ?? 0,
            cache_read_input_tokens: entry.cache_read_input_tokens ?? 0,
            cache_creation_input_tokens: entry.cache_creation_input_tokens ?? 0,
            model: entry.model ?? responseModel,
          }))
      : [{ ...usage, model: responseModel }];

  const total: ClaudeCost = {
    costUsd: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    unknownModels: [],
  };
  for (const attempt of attempts) {
    const model = attempt.model ?? responseModel;
    const known = ratesFor(model);
    if (!known && !total.unknownModels.includes(model)) total.unknownModels.push(model);
    const price = known ?? FALLBACK_RATES;
    const cacheRead = attempt.cache_read_input_tokens ?? 0;
    const cacheWrite = attempt.cache_creation_input_tokens ?? 0;
    total.inputTokens += attempt.input_tokens;
    total.outputTokens += attempt.output_tokens;
    total.cacheReadTokens += cacheRead;
    total.cacheWriteTokens += cacheWrite;
    total.costUsd +=
      (attempt.input_tokens * price.input +
        attempt.output_tokens * price.output +
        cacheRead * price.cacheRead +
        cacheWrite * price.cacheWrite) /
      1_000_000;
  }
  total.costUsd = roundUsd(total.costUsd);
  return total;
}

/** Costs are stored with 6 decimals (database column Decimal(12, 6)). */
export function roundUsd(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

import { describe, expect, it } from 'vitest';
import { claudeCost, roundUsd } from '../src/ai/pricing';

describe('claudeCost', () => {
  it('prices input, output and cache tokens of Claude Opus 5.5', () => {
    const cost = claudeCost('claude-opus-5-5', {
      input_tokens: 10_000,
      output_tokens: 2_000,
      cache_read_input_tokens: 50_000,
      cache_creation_input_tokens: 4_000,
    });
    // 10k × $4 + 2k × $20 + 50k × $0.20 + 4k × $5, per million
    expect(cost.costUsd).toBeCloseTo(0.04 + 0.04 + 0.01 + 0.02, 6);
    expect(cost).toMatchObject({
      inputTokens: 10_000,
      outputTokens: 2_000,
      cacheReadTokens: 50_000,
      cacheWriteTokens: 4_000,
      unknownModels: [],
    });
  });

  it('prices every attempt of a refusal fallback at its own model', () => {
    const cost = claudeCost('claude-opus-4-8', {
      input_tokens: 1_000,
      output_tokens: 500,
      iterations: [
        { type: 'message', model: 'claude-opus-5-5', input_tokens: 1_000, output_tokens: 100 },
        {
          type: 'fallback_message',
          model: 'claude-opus-4-8',
          input_tokens: 1_000,
          output_tokens: 500,
        },
      ],
    });
    // Opus 5.5: 1k × 4 + 100 × 20 = 0.006; Opus 4.8: 1k × 5 + 500 × 25 = 0.0175
    expect(cost.costUsd).toBeCloseTo(0.0235, 6);
    expect(cost.inputTokens).toBe(2_000);
    expect(cost.outputTokens).toBe(600);
  });

  it('uses the response model for iterations without one, and skips entries without tokens', () => {
    const cost = claudeCost('claude-opus-5-5', {
      input_tokens: 1_000,
      output_tokens: 0,
      iterations: [
        { type: 'message', model: null, input_tokens: 1_000, output_tokens: 0 },
        { type: 'other' },
      ],
    });
    expect(cost.costUsd).toBeCloseTo(0.004, 6);
  });

  it('counts an unknown model at the highest rate and names it', () => {
    const cost = claudeCost('claude-future-9', { input_tokens: 1_000_000, output_tokens: 0 });
    expect(cost.costUsd).toBe(10);
    expect(cost.unknownModels).toEqual(['claude-future-9']);
  });

  it('knows dated snapshot names', () => {
    const cost = claudeCost('claude-opus-5-5-20261201', {
      input_tokens: 1_000_000,
      output_tokens: 0,
    });
    expect(cost.costUsd).toBe(4);
    expect(cost.unknownModels).toEqual([]);
  });
});

describe('roundUsd', () => {
  it('keeps 6 decimals (database column)', () => {
    expect(roundUsd(0.1234567)).toBe(0.123457);
  });
});

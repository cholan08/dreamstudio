import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  DEFAULT_GROK_MODEL,
  grokCost,
  grokTestMode,
  readGrokStructured,
  toGrokRequest,
} from '../src/ai/grok-test';

describe('grokTestMode', () => {
  const env = { AI_TEST_PROVIDER: 'grok', XAI_API_KEY: 'test-key' };

  it('is on only locally, with the switch and a key', () => {
    expect(grokTestMode(env)).toEqual({ enabled: true, model: DEFAULT_GROK_MODEL });
    expect(grokTestMode({ ...env, XAI_MODEL: 'grok-4.7-latest' }).model).toBe('grok-4.7-latest');
    expect(grokTestMode({ XAI_API_KEY: 'test-key' }).enabled).toBe(false);
    expect(grokTestMode({ AI_TEST_PROVIDER: 'grok' }).enabled).toBe(false);
  });

  it('is never on Railway or in production', () => {
    expect(grokTestMode({ ...env, RAILWAY_ENVIRONMENT_NAME: 'production' }).enabled).toBe(false);
    expect(grokTestMode({ ...env, RAILWAY_PROJECT_ID: 'x' }).enabled).toBe(false);
    expect(grokTestMode({ ...env, NODE_ENV: 'production' }).enabled).toBe(false);
  });
});

const schema = z.object({ answer: z.string().nullable() });

describe('toGrokRequest', () => {
  it('turns our request into the xAI Responses API shape', () => {
    const body = toGrokRequest({
      model: 'grok-4.7',
      system: [{ text: 'Instructions.' }, { text: 'Library.' }],
      content: [
        { type: 'text', text: 'S1: name "Oak"' },
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
        { type: 'image', source: { type: 'base64', media_type: 'image/gif', data: 'BBBB' } },
      ],
      schema,
      effort: 'medium',
      maxOutputTokens: 16_000,
    });
    expect(body.instructions).toBe('Instructions.\n\nLibrary.');
    expect(body.store).toBe(false);
    expect(body.reasoning).toEqual({ effort: 'medium' });
    // GIF is not read by Grok: left out.
    expect(body.input[0]!.content).toEqual([
      { type: 'input_text', text: 'S1: name "Oak"' },
      { type: 'input_image', image_url: 'data:image/png;base64,AAAA' },
    ]);
    expect(body.text.format).toMatchObject({ type: 'json_schema', name: 'answer', strict: true });
    expect(body.text.format.schema).not.toHaveProperty('$schema');
    expect(body.text.format.schema).toMatchObject({ type: 'object', required: ['answer'] });
  });
});

describe('readGrokStructured', () => {
  const reply = (text: string, status = 'completed') => ({
    status,
    output: [
      { type: 'reasoning', content: [] },
      { type: 'message', content: [{ type: 'output_text', text }] },
    ],
  });

  it('reads the JSON of the message output', () => {
    expect(readGrokStructured(reply('{"answer":"oak"}'), schema)).toEqual({
      kind: 'ok',
      value: { answer: 'oak' },
    });
  });

  it('reports a cut-off or unreadable answer', () => {
    expect(readGrokStructured(reply('{"ans', 'incomplete'), schema).kind).toBe('truncated');
    expect(readGrokStructured(reply('{"answer":1}'), schema).kind).toBe('invalid');
    expect(readGrokStructured({ output: [] }, schema).kind).toBe('invalid');
  });
});

describe('grokCost', () => {
  it("uses xAI's own cost when given", () => {
    expect(
      grokCost({ input_tokens: 10, output_tokens: 5, cost_in_nano_usd: 1_234_000 }).costUsd,
    ).toBe(0.001234);
  });

  it('else prices tokens at the grok-4.7 rates', () => {
    const cost = grokCost({
      input_tokens: 100_000,
      output_tokens: 10_000,
      input_tokens_details: { cached_tokens: 40_000 },
    });
    // 60k × $2 + 40k × $0.50 + 10k × $6, per million
    expect(cost.costUsd).toBeCloseTo(0.12 + 0.02 + 0.06, 6);
    expect(cost).toMatchObject({
      inputTokens: 100_000,
      outputTokens: 10_000,
      cacheReadTokens: 40_000,
    });
  });
});

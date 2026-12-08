import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readStructured } from '../src/ai/claude-response';

const schema = z.object({ answer: z.string() });

describe('readStructured', () => {
  it('reads the JSON in the last text block (after thinking and fallback blocks)', () => {
    const outcome = readStructured(
      {
        stop_reason: 'end_turn',
        content: [
          { type: 'thinking' },
          { type: 'fallback' },
          { type: 'text', text: '{"answer":"oak"}' },
        ],
      },
      schema,
    );
    expect(outcome).toEqual({ kind: 'ok', value: { answer: 'oak' } });
  });

  it('reports a refusal and a cut-off answer', () => {
    expect(readStructured({ stop_reason: 'refusal', content: [] }, schema).kind).toBe('refused');
    expect(
      readStructured(
        { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"ans' }] },
        schema,
      ).kind,
    ).toBe('truncated');
  });

  it('rejects broken JSON, a wrong shape, and a missing text block', () => {
    const reply = (text?: string) => ({
      stop_reason: 'end_turn',
      content: text === undefined ? [] : [{ type: 'text', text }],
    });
    expect(readStructured(reply('not json'), schema).kind).toBe('invalid');
    expect(readStructured(reply('{"answer": 3}'), schema).kind).toBe('invalid');
    expect(readStructured(reply(), schema).kind).toBe('invalid');
  });
});

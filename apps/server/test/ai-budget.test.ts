import { describe, expect, it } from 'vitest';
import { checkBudget, monthWindow, monthWindowOf } from '../src/ai/budget';

describe('monthWindow (India time)', () => {
  it('starts the month at midnight in India (18:30 UTC the day before)', () => {
    const window = monthWindow(new Date('2026-12-08T10:00:00Z'));
    expect(window.month).toBe('2026-12');
    expect(window.start.toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(window.end.toISOString()).toBe('2026-12-31T18:30:00.000Z');
  });

  it('is already the next month in India on the evening of the last day (UTC)', () => {
    expect(monthWindow(new Date('2026-12-31T18:30:00Z')).month).toBe('2027-01');
    expect(monthWindow(new Date('2026-12-31T18:29:59Z')).month).toBe('2026-12');
  });

  it('crosses the year', () => {
    const window = monthWindowOf('2026-12');
    expect(window.end.toISOString()).toBe('2026-12-31T18:30:00.000Z');
    expect(monthWindowOf('2027-01').start.toISOString()).toBe(window.end.toISOString());
  });
});

describe('checkBudget', () => {
  const base = { enabled: true, configured: true, limitUsd: 20, usedUsd: 5 };

  it('allows a call under the limit', () => {
    expect(checkBudget(base)).toBe('ok');
  });

  it('stops when switched off, before anything else', () => {
    expect(checkBudget({ ...base, enabled: false, configured: false, usedUsd: 99 })).toBe('off');
  });

  it('stops when the service has no key', () => {
    expect(checkBudget({ ...base, configured: false })).toBe('not-configured');
  });

  it('stops at the limit (and a limit of 0 means no AI this month)', () => {
    expect(checkBudget({ ...base, usedUsd: 20 })).toBe('limit');
    expect(checkBudget({ ...base, limitUsd: 0, usedUsd: 0 })).toBe('limit');
    expect(checkBudget({ ...base, usedUsd: 19.99 })).toBe('ok');
  });
});

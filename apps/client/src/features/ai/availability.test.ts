import { describe, expect, it } from 'vitest';
import type { AiStatus } from '@dreamstudio/shared';
import { aiAvailability, formatUsd } from './availability';

const status = (patch: Partial<AiStatus> = {}): AiStatus => ({
  enabled: true,
  configured: { claude: true, images: false },
  month: '2026-12',
  usedUsd: 1.5,
  limitUsd: 20,
  paused: false,
  testMode: null,
  resetsAt: '2026-12-31T18:30:00.000Z',
  ...patch,
});

describe('aiAvailability', () => {
  it('hides AI buttons while loading and when the company switch is off', () => {
    expect(aiAvailability(undefined, 'claude')).toEqual({ visible: false, disabledReason: null });
    expect(aiAvailability(status({ enabled: false }), 'claude').visible).toBe(false);
  });

  it('is usable when on, set up and under the limit', () => {
    expect(aiAvailability(status(), 'claude')).toEqual({ visible: true, disabledReason: null });
  });

  it('explains a missing server key per service', () => {
    const result = aiAvailability(status(), 'images');
    expect(result.visible).toBe(true);
    expect(result.disabledReason).toMatch(/not set up/);
  });

  it('pauses at the monthly limit', () => {
    const result = aiAvailability(status({ paused: true }), 'claude');
    expect(result.visible).toBe(true);
    expect(result.disabledReason).toMatch(/limit is reached/);
  });
});

describe('formatUsd', () => {
  it('shows cents, and more digits below one cent', () => {
    expect(formatUsd(0)).toBe('$0.00');
    expect(formatUsd(12.3)).toBe('$12.30');
    expect(formatUsd(0.0042)).toBe('$0.0042');
  });
});

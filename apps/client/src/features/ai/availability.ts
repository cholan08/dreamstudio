import type { AiStatus } from '@dreamstudio/shared';

/** Claude (material matching, assistant) or fal.ai (upscaling, creators). */
export type AiServiceKind = keyof AiStatus['configured'];

export interface AiAvailability {
  /** Show the AI button at all (hidden while the company switch is off). */
  visible: boolean;
  /** Why the button is disabled now (null = usable). */
  disabledReason: string | null;
}

/**
 * How an AI button should look. Pure (availability.test.ts). While the status is loading the
 * button stays hidden, so it never flashes up for a company that has AI turned off.
 */
export function aiAvailability(
  status: AiStatus | undefined,
  service: AiServiceKind,
): AiAvailability {
  if (!status || !status.enabled) return { visible: false, disabledReason: null };
  if (!status.configured[service]) {
    return { visible: true, disabledReason: 'This AI feature is not set up on the server yet.' };
  }
  if (status.paused) {
    return {
      visible: true,
      disabledReason: `This month's AI limit is reached. It starts again on ${formatDate(status.resetsAt)}.`,
    };
  }
  return { visible: true, disabledReason: null };
}

/** "$0.42" — AI costs are small, so show cents (and more digits under one cent). */
export function formatUsd(value: number): string {
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

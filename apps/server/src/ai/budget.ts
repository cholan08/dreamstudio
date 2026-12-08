/**
 * Monthly AI limit. Pure (tested in test/ai-budget.test.ts).
 *
 * A month is the calendar month in India time (UTC+05:30, no daylight saving), where the
 * client works, so the limit resets at midnight on the 1st for them.
 */
export const BILLING_UTC_OFFSET_MINUTES = 5 * 60 + 30;
const OFFSET_MS = BILLING_UTC_OFFSET_MINUTES * 60_000;

export interface MonthWindow {
  /** "2026-12" */
  month: string;
  /** First moment of the month (UTC instant). */
  start: Date;
  /** First moment of the next month (UTC instant). */
  end: Date;
}

/** The billing month that contains `now`. */
export function monthWindow(now: Date): MonthWindow {
  const local = new Date(now.getTime() + OFFSET_MS);
  return windowFor(local.getUTCFullYear(), local.getUTCMonth());
}

/** The billing month named "YYYY-MM". */
export function monthWindowOf(month: string): MonthWindow {
  const [year, monthNumber] = month.split('-').map(Number);
  return windowFor(year, monthNumber - 1);
}

function windowFor(year: number, monthIndex: number): MonthWindow {
  const start = new Date(Date.UTC(year, monthIndex, 1) - OFFSET_MS);
  const end = new Date(Date.UTC(year, monthIndex + 1, 1) - OFFSET_MS);
  const month = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  return { month, start, end };
}

export type BudgetCheck = 'ok' | 'off' | 'not-configured' | 'limit';

/**
 * May a new AI call start? The limit is "soft": a call that is already running when the limit
 * is reached still finishes, so a month can end slightly above the limit.
 */
export function checkBudget(input: {
  enabled: boolean;
  configured: boolean;
  limitUsd: number;
  usedUsd: number;
}): BudgetCheck {
  if (!input.enabled) return 'off';
  if (!input.configured) return 'not-configured';
  if (input.usedUsd >= input.limitUsd) return 'limit';
  return 'ok';
}

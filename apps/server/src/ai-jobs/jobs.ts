import type { AiJob, AiJobStatus } from '@dreamstudio/shared';

/**
 * AI jobs (4K upscaling; later the creators): pure rules, tested in test/ai-jobs.test.ts.
 * The browser polls every few seconds; the server asks fal at most every `CHECK_EVERY_MS`.
 */

/** Ask fal about one job at most this often (several browsers may poll the same job). */
export const CHECK_EVERY_MS = 2_000;
/** A job not done by then is given up. */
export const JOB_TIME_LIMIT_MS: Record<string, number> = { UPSCALE: 15 * 60_000 };
/** The list shows jobs from this far back (failed ones stay visible for a while). */
export const RECENT_JOBS_MS = 24 * 60 * 60_000;
/** Largest image accepted back from fal. */
export const MAX_RESULT_BYTES = 80 * 1024 * 1024;

export const OPEN_STATUSES: AiJobStatus[] = ['QUEUED', 'RUNNING'];

/** What to do with a job when the browser asks about it. */
export function nextStep(
  job: { status: AiJobStatus; feature: string; createdAt: Date; checkedAt: Date | null },
  now: Date,
): 'none' | 'wait' | 'timeout' | 'check' {
  if (!OPEN_STATUSES.includes(job.status)) return 'none';
  const limit = JOB_TIME_LIMIT_MS[job.feature] ?? 15 * 60_000;
  if (now.getTime() - job.createdAt.getTime() > limit) return 'timeout';
  if (job.checkedAt && now.getTime() - job.checkedAt.getTime() < CHECK_EVERY_MS) return 'wait';
  return 'check';
}

/** fal's queue state → our job state. */
export const statusFromFal = (status: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED'): AiJobStatus =>
  status === 'IN_QUEUE' ? 'QUEUED' : status === 'IN_PROGRESS' ? 'RUNNING' : 'SAVING';

const readId = (value: unknown, key: string): string | null => {
  if (value && typeof value === 'object' && key in value) {
    const id = (value as Record<string, unknown>)[key];
    return typeof id === 'string' ? id : null;
  }
  return null;
};

/** A database row → what the browser sees. */
export function toJobRecord(row: {
  id: string;
  feature: AiJob['feature'];
  status: AiJobStatus;
  input: unknown;
  result: unknown;
  error: string | null;
  createdAt: Date;
  finishedAt: Date | null;
}): AiJob {
  return {
    id: row.id,
    feature: row.feature,
    status: row.status,
    sourceId: readId(row.input, 'renderId'),
    resultId: readId(row.result, 'renderId'),
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

/** Only images from fal's own file servers are downloaded. */
export function isFalFileUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'fal.media' ||
        parsed.hostname.endsWith('.fal.media') ||
        parsed.hostname.endsWith('.fal.ai') ||
        parsed.hostname.endsWith('.fal.run'))
    );
  } catch {
    return false;
  }
}

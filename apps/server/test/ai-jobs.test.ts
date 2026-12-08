import { describe, expect, it } from 'vitest';
import { upscaleCostUsd, upscaleTarget } from '@dreamstudio/shared';
import {
  CHECK_EVERY_MS,
  isFalFileUrl,
  nextStep,
  statusFromFal,
  toJobRecord,
} from '../src/ai-jobs/jobs';

describe('upscaleTarget', () => {
  it('makes HD and 2K images 4K (short side 2160, even sides)', () => {
    expect(upscaleTarget(1920, 1080)).toEqual({ factor: 2, width: 3840, height: 2160 });
    expect(upscaleTarget(2560, 1440)).toEqual({ factor: 1.5, width: 3840, height: 2160 });
    // Portrait 4:5 HD: 1080 × 1350 → 2160 × 2700.
    expect(upscaleTarget(1080, 1350)).toEqual({ factor: 2, width: 2160, height: 2700 });
  });

  it('refuses images that are already 4K, or would need more than 4×', () => {
    expect(upscaleTarget(3840, 2160)).toBeNull();
    expect(upscaleTarget(400, 300)).toBeNull();
    expect(upscaleTarget(0, 0)).toBeNull();
  });
});

describe('upscaleCostUsd', () => {
  it('charges $0.08 per started 24 megapixels of output', () => {
    expect(upscaleCostUsd(3840, 2160)).toBeCloseTo(0.08);
    expect(upscaleCostUsd(6000, 5000)).toBeCloseTo(0.16);
    expect(upscaleCostUsd(10, 10)).toBeCloseTo(0.08);
  });
});

describe('nextStep', () => {
  const created = new Date('2026-12-09T10:00:00Z');
  const job = (patch: Partial<Parameters<typeof nextStep>[0]>) => ({
    status: 'QUEUED' as const,
    feature: 'UPSCALE',
    createdAt: created,
    checkedAt: null,
    ...patch,
  });
  const at = (ms: number) => new Date(created.getTime() + ms);

  it('checks open jobs, but not more often than every few seconds', () => {
    expect(nextStep(job({}), at(1000))).toBe('check');
    expect(nextStep(job({ checkedAt: at(1000) }), at(1000 + CHECK_EVERY_MS - 1))).toBe('wait');
    expect(nextStep(job({ checkedAt: at(1000) }), at(1000 + CHECK_EVERY_MS + 1))).toBe('check');
  });

  it('gives up after 15 minutes and leaves finished jobs alone', () => {
    expect(nextStep(job({}), at(15 * 60_000 + 1))).toBe('timeout');
    expect(nextStep(job({ status: 'DONE' }), at(1000))).toBe('none');
    expect(nextStep(job({ status: 'SAVING' }), at(1000))).toBe('none');
  });
});

describe('job helpers', () => {
  it('maps fal statuses', () => {
    expect(statusFromFal('IN_QUEUE')).toBe('QUEUED');
    expect(statusFromFal('IN_PROGRESS')).toBe('RUNNING');
    expect(statusFromFal('COMPLETED')).toBe('SAVING');
  });

  it('reads source and result ids for the browser', () => {
    const record = toJobRecord({
      id: 'job-1',
      feature: 'UPSCALE',
      status: 'DONE',
      input: { renderId: 'r-1', width: 3840, height: 2160 },
      result: { renderId: 'r-2' },
      error: null,
      createdAt: new Date('2026-12-09T10:00:00Z'),
      finishedAt: new Date('2026-12-09T10:01:00Z'),
    });
    expect(record).toMatchObject({ sourceId: 'r-1', resultId: 'r-2', status: 'DONE' });
    expect(
      toJobRecord({ ...record, input: null, result: null, createdAt: new Date(), finishedAt: null })
        .sourceId,
    ).toBeNull();
  });

  it('downloads results only from fal file servers', () => {
    expect(isFalFileUrl('https://v3.fal.media/files/abc/image.png')).toBe(true);
    expect(isFalFileUrl('https://fal.media/files/x.jpg')).toBe(true);
    expect(isFalFileUrl('http://v3.fal.media/files/x.jpg')).toBe(false);
    expect(isFalFileUrl('https://fal.media.evil.com/x.jpg')).toBe(false);
    expect(isFalFileUrl('not a url')).toBe(false);
  });
});

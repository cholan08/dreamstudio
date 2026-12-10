import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { S3Client } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  parseContentRange,
  parseRangeHeader,
  rangeHeaderValue,
  resolveRange,
} from '../src/storage/byte-range';
import { DiskStorage } from '../src/storage/disk-storage';
import { R2Storage, r2ConfigFromEnv } from '../src/storage/r2-storage';
import { storageFromEnv } from '../src/storage/storage.service';
import { checkKey } from '../src/storage/storage.types';

const readAll = async (stream: Readable): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer));
  return Buffer.concat(chunks).toString('utf8');
};

describe('byte ranges', () => {
  it('reads the three single-range forms', () => {
    expect(parseRangeHeader('bytes=0-99')).toEqual({ start: 0, end: 99 });
    expect(parseRangeHeader('bytes=100-')).toEqual({ start: 100 });
    expect(parseRangeHeader('bytes=-500')).toEqual({ suffix: 500 });
  });

  it('ignores missing, multiple, reversed and other ranges (whole file)', () => {
    for (const header of [
      undefined,
      '',
      'bytes=-',
      'bytes=0-1,5-9',
      'bytes=9-1',
      'items=0-1',
      'bytes=-0',
    ]) {
      expect(parseRangeHeader(header)).toBeNull();
    }
  });

  it('fits a request to the file size', () => {
    expect(resolveRange({ start: 0, end: 99 }, 1000)).toEqual({ start: 0, end: 99 });
    expect(resolveRange({ start: 900, end: 5000 }, 1000)).toEqual({ start: 900, end: 999 });
    expect(resolveRange({ start: 10 }, 1000)).toEqual({ start: 10, end: 999 });
    expect(resolveRange({ suffix: 100 }, 1000)).toEqual({ start: 900, end: 999 });
    expect(resolveRange({ suffix: 5000 }, 1000)).toEqual({ start: 0, end: 999 });
    expect(resolveRange({ start: 1000 }, 1000)).toBeNull();
    expect(resolveRange({ start: 0 }, 0)).toBeNull();
  });

  it('writes and reads the headers R2 uses', () => {
    expect(rangeHeaderValue({ start: 5 })).toBe('bytes=5-');
    expect(rangeHeaderValue({ start: 5, end: 9 })).toBe('bytes=5-9');
    expect(rangeHeaderValue({ suffix: 3 })).toBe('bytes=-3');
    expect(parseContentRange('bytes 0-99/1234')).toEqual({
      range: { start: 0, end: 99 },
      size: 1234,
    });
    expect(parseContentRange(undefined)).toBeNull();
  });
});

describe('storage keys', () => {
  it('accepts our own paths', () => {
    expect(checkKey('renders/abc/image.jpg')).toBe('renders/abc/image.jpg');
  });

  it('rejects paths that could leave the storage folder', () => {
    for (const key of [
      '',
      '/etc/passwd',
      '../x',
      'a/../../x',
      'a//b',
      'a\\b',
      'a/./b',
      'a\u0000b',
    ]) {
      expect(() => checkKey(key)).toThrow('Invalid storage key');
    }
  });
});

describe('choosing the storage', () => {
  const r2 = {
    R2_ACCOUNT_ID: 'account',
    R2_ACCESS_KEY_ID: 'id',
    R2_SECRET_ACCESS_KEY: 'secret',
    R2_BUCKET: 'dreamstudio-dev',
  };

  it('uses the disk unless STORAGE_DRIVER=r2 — R2 keys alone switch nothing', () => {
    expect(storageFromEnv({ ...r2 })).toBeInstanceOf(DiskStorage);
    expect(storageFromEnv({ ...r2, STORAGE_DRIVER: ' R2 ' })).toBeInstanceOf(R2Storage);
    expect(storageFromEnv({ STORAGE_DRIVER: 'disk', STORAGE_DIR: '/data' }).description).toContain(
      'disk',
    );
  });

  it('names missing R2 variables, never values', () => {
    const error = () =>
      r2ConfigFromEnv({ R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'top-secret' });
    expect(error).toThrow('R2_ACCOUNT_ID, R2_BUCKET');
    expect(error).not.toThrow('top-secret');
  });

  it('refuses an unknown driver', () => {
    expect(() => storageFromEnv({ STORAGE_DRIVER: 's3' })).toThrow('Unknown STORAGE_DRIVER');
  });
});

describe('DiskStorage', () => {
  let root: string;
  let disk: DiskStorage;
  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'dreamstudio-storage-'));
    disk = new DiskStorage(root);
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  it('writes, reads (whole or a range) and deletes', async () => {
    await disk.put('renders/r1/video.mp4', '0123456789');
    const whole = await disk.open('renders/r1/video.mp4');
    expect(whole?.size).toBe(10);
    expect(whole?.range).toBeUndefined();
    expect(await readAll(whole!.stream)).toBe('0123456789');

    const part = await disk.open('renders/r1/video.mp4', { start: 2, end: 4 });
    expect(part?.range).toEqual({ start: 2, end: 4 });
    expect(part?.size).toBe(10);
    expect(await readAll(part!.stream)).toBe('234');

    const tooFar = await disk.open('renders/r1/video.mp4', { start: 50 });
    expect(tooFar?.range).toBeUndefined();
    await readAll(tooFar!.stream);

    await disk.remove('renders/r1/video.mp4');
    await disk.remove('renders/r1/video.mp4');
    expect(await disk.open('renders/r1/video.mp4')).toBeNull();
  });
});

describe('R2Storage (S3 calls replaced by a stand-in)', () => {
  const storage = new R2Storage({
    accountId: 'account',
    accessKeyId: 'id',
    secretAccessKey: 'secret',
    bucket: 'dreamstudio-dev',
  });
  const s3Error = (status: number) =>
    Object.assign(new Error(`status ${status}`), { $metadata: { httpStatusCode: status } });

  it('reads a whole file, a range, a missing file, and falls back when a range does not fit', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send') as unknown as ReturnType<typeof vi.fn>;
    send
      .mockResolvedValueOnce({ Body: Readable.from([Buffer.from('hello')]), ContentLength: 5 })
      .mockResolvedValueOnce({
        Body: Readable.from([Buffer.from('ell')]),
        ContentLength: 3,
        ContentRange: 'bytes 1-3/5',
      })
      .mockRejectedValueOnce(s3Error(404))
      .mockRejectedValueOnce(s3Error(416))
      .mockResolvedValueOnce({ Body: Readable.from([Buffer.from('hello')]), ContentLength: 5 });

    const whole = await storage.open('renders/r1/image.jpg');
    expect(whole?.size).toBe(5);
    expect(await readAll(whole!.stream)).toBe('hello');

    const part = await storage.open('renders/r1/video.mp4', { start: 1, end: 3 });
    expect(part).toMatchObject({ size: 5, range: { start: 1, end: 3 } });
    const rangeInput = (send.mock.calls[1]?.[0] as { input: { Range?: string } }).input;
    expect(rangeInput.Range).toBe('bytes=1-3');

    expect(await storage.open('renders/missing.jpg')).toBeNull();

    const fallback = await storage.open('renders/r1/video.mp4', { start: 99 });
    expect(fallback?.range).toBeUndefined();
    expect(fallback?.size).toBe(5);

    send.mockRejectedValueOnce(s3Error(500));
    await expect(storage.open('renders/r1/image.jpg')).rejects.toThrow('status 500');
    send.mockRestore();
  });

  it('uploads with a content type and reports missing files as null size', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send') as unknown as ReturnType<typeof vi.fn>;
    send
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(s3Error(404))
      .mockResolvedValueOnce({ ContentLength: 42 });

    await storage.put('imports/i1/model.glb', new Uint8Array([1, 2, 3]));
    const putInput = (send.mock.calls[0]?.[0] as { input: Record<string, unknown> }).input;
    expect(putInput).toMatchObject({
      Bucket: 'dreamstudio-dev',
      Key: 'imports/i1/model.glb',
      ContentType: 'model/gltf-binary',
    });

    expect(await storage.sizeOf('imports/i1/source.zip')).toBeNull();
    expect(await storage.sizeOf('imports/i1/model.glb')).toBe(42);
    send.mockRestore();
  });
});

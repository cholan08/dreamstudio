import type { Readable } from 'node:stream';
import type { ByteRange, RangeRequest } from './byte-range';

export interface StoredFile {
  stream: Readable;
  /** Size of the whole file in bytes. */
  size: number;
  /** Set when only part of the file was opened (a byte range). */
  range?: ByteRange;
}

/** Where files live: the local disk / a Railway Volume, or Cloudflare R2. */
export interface StorageBackend {
  readonly description: string;
  put(key: string, data: Uint8Array | string): Promise<void>;
  /** Deletes a file; no error if it does not exist. */
  remove(key: string): Promise<void>;
  /** Null when the file does not exist. A range that does not fit opens the whole file. */
  open(key: string, range?: RangeRequest): Promise<StoredFile | null>;
}

/**
 * Storage keys are our own paths like `imports/<id>/model.glb` — never names from users.
 * Rejects anything that could reach outside the storage folder.
 */
export function checkKey(key: string): string {
  const bad =
    key === '' ||
    key.startsWith('/') ||
    key.includes('\\') ||
    key.split('/').some((part) => part === '' || part === '.' || part === '..') ||
    /[\u0000-\u001f]/.test(key);
  if (bad) throw new Error(`Invalid storage key: ${key}`);
  return key;
}

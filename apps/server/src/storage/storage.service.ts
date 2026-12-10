import { Injectable, Logger } from '@nestjs/common';
import path from 'node:path';
import type { RangeRequest } from './byte-range';
import { DiskStorage } from './disk-storage';
import { R2Storage, r2ConfigFromEnv } from './r2-storage';
import type { StorageBackend, StoredFile } from './storage.types';

/**
 * Chooses where files live from `STORAGE_DRIVER`: `disk` (default — `STORAGE_DIR`, else
 * `apps/server/.data`) or `r2` (Cloudflare R2, needs the `R2_*` variables). The R2 keys alone
 * switch nothing, so files can be copied over before the switch (`scripts/copy-to-r2.mjs`).
 */
export function storageFromEnv(env: NodeJS.ProcessEnv = process.env): StorageBackend {
  const driver = (env.STORAGE_DRIVER ?? '').trim().toLowerCase() || 'disk';
  if (driver === 'r2') return new R2Storage(r2ConfigFromEnv(env));
  if (driver === 'disk') return new DiskStorage(path.resolve(env.STORAGE_DIR ?? '.data'));
  throw new Error(`Unknown STORAGE_DRIVER "${driver}" (use "disk" or "r2").`);
}

/** File storage for every module: imports, materials, furniture, images, videos, logos. */
@Injectable()
export class StorageService {
  private readonly backend: StorageBackend;

  constructor() {
    this.backend = storageFromEnv();
    new Logger('Storage').log(`Files: ${this.backend.description}`);
  }

  put(key: string, data: Uint8Array | string): Promise<void> {
    return this.backend.put(key, data);
  }

  /** Deletes a file; no error if it does not exist. */
  remove(key: string): Promise<void> {
    return this.backend.remove(key);
  }

  /**
   * Opens a file for reading; null when it does not exist. With a byte range (videos), only that
   * part is read — `range` in the result says which bytes, `size` is the whole file.
   */
  openStream(key: string, range?: RangeRequest): Promise<StoredFile | null> {
    return this.backend.open(key, range);
  }
}

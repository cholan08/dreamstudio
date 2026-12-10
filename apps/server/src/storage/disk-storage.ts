import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveRange, type RangeRequest } from './byte-range';
import { checkKey, type StorageBackend, type StoredFile } from './storage.types';

const isNotFound = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';

/** Files in a folder: `apps/server/.data` locally, the Railway Volume (`/data`) online. */
export class DiskStorage implements StorageBackend {
  readonly description: string;

  constructor(private readonly root: string) {
    this.description = `disk (${root})`;
  }

  private pathFor(key: string): string {
    const file = path.resolve(this.root, checkKey(key));
    if (!file.startsWith(this.root + path.sep)) throw new Error(`Invalid storage key: ${key}`);
    return file;
  }

  async put(key: string, data: Uint8Array | string): Promise<void> {
    const file = this.pathFor(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }

  async open(key: string, request?: RangeRequest): Promise<StoredFile | null> {
    const file = this.pathFor(key);
    try {
      const { size } = await stat(file);
      const range = request ? resolveRange(request, size) : null;
      if (!range) return { stream: createReadStream(file), size };
      return { stream: createReadStream(file, range), size, range };
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }
}

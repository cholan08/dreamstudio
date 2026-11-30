import { Injectable } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';

const isNotFound = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';

/**
 * File storage. For now: the local disk (`apps/server/.data`, git-ignored).
 * Will move to Cloudflare R2 behind these same methods once the account exists.
 */
@Injectable()
export class StorageService {
  private readonly root = path.resolve(process.env.STORAGE_DIR ?? '.data');

  private pathFor(key: string): string {
    const file = path.resolve(this.root, key);
    if (!file.startsWith(this.root + path.sep)) throw new Error(`Invalid storage key: ${key}`);
    return file;
  }

  async put(key: string, data: Uint8Array | string): Promise<void> {
    const file = this.pathFor(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }

  /** Deletes a file; no error if it does not exist. */
  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }

  async getText(key: string): Promise<string | null> {
    try {
      return await readFile(this.pathFor(key), 'utf8');
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  async openStream(key: string): Promise<{ stream: Readable; size: number } | null> {
    const file = this.pathFor(key);
    try {
      const info = await stat(file);
      return { stream: createReadStream(file), size: info.size };
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }
}

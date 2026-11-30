import { Injectable } from '@nestjs/common';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { ImportError, type ConvertOptions, type ConvertResult } from '@dreamstudio/importer';
import type { ImportWorkerJob, ImportWorkerResult } from './import.worker';

/** Imports converting at the same time; more wait their turn. */
const MAX_PARALLEL_IMPORTS = 2;
const IMPORT_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Runs the Cabinet Vision importer in a worker thread, so a big import never freezes
 * the API for other users. Chosen instead of Redis + BullMQ: enough for one company,
 * nothing extra to host (see docs/TECH-STACK.md §10).
 */
@Injectable()
export class ImportConverterService {
  private running = 0;
  private readonly waiting: Array<() => void> = [];

  async convert(
    archive: Uint8Array,
    options: ConvertOptions,
    source: Pick<ImportWorkerJob, 'format' | 'fileName'> = { format: 'archive', fileName: '' },
  ): Promise<ConvertResult> {
    await this.acquireSlot();
    try {
      return await this.runInWorker({ archive, options, ...source });
    } finally {
      this.releaseSlot();
    }
  }

  private acquireSlot(): Promise<void> {
    if (this.running < MAX_PARALLEL_IMPORTS) {
      this.running++;
      return Promise.resolve();
    }
    return new Promise((resolve) =>
      this.waiting.push(() => {
        this.running++;
        resolve();
      }),
    );
  }

  private releaseSlot(): void {
    this.running--;
    this.waiting.shift()?.();
  }

  private runInWorker(job: ImportWorkerJob): Promise<ConvertResult> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(path.join(__dirname, 'import.worker.js'), { workerData: job });

      let settled = false;
      const finish = (settle: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        settle();
      };

      const timer = setTimeout(() => {
        finish(() =>
          reject(new ImportError('The import took too long and was stopped. Please try again.')),
        );
        void worker.terminate();
      }, IMPORT_TIMEOUT_MS);

      worker.once('message', (result: ImportWorkerResult) =>
        finish(() => {
          if (result.ok) resolve({ glb: result.glb, report: result.report });
          else
            reject(result.userError ? new ImportError(result.message) : new Error(result.message));
        }),
      );
      worker.once('error', (error) => finish(() => reject(error)));
      worker.once('exit', (code) =>
        finish(() =>
          reject(new Error(`The import worker stopped unexpectedly (exit code ${code}).`)),
        ),
      );
    });
  }
}

/**
 * Runs inside a worker thread (started by ImportConverterService).
 * Converts one Cabinet Vision archive and sends the result back to the main thread.
 */
import { parentPort, workerData } from 'node:worker_threads';
import type { ImportReport } from '@dreamstudio/shared';
import {
  convertCabinetVisionArchive,
  convertCabinetVisionDae,
  convertCabinetVisionDxf,
  ImportError,
  type ConvertOptions,
} from '@dreamstudio/importer';

export interface ImportWorkerJob {
  archive: Uint8Array;
  options: ConvertOptions;
  /** ZIP / .vok archive, a loose COLLADA .dae (no textures), or a DXF file. */
  format: 'archive' | 'dae' | 'dxf';
  fileName: string;
}

export type ImportWorkerResult =
  | { ok: true; glb: Uint8Array; report: ImportReport }
  | { ok: false; userError: boolean; message: string };

async function run(): Promise<void> {
  // Only does something inside a worker thread.
  if (!parentPort) return;

  const { archive, options, format, fileName } = workerData as ImportWorkerJob;
  let result: ImportWorkerResult;
  const transfer: ArrayBuffer[] = [];
  try {
    const { glb, report } =
      format === 'dxf'
        ? await convertCabinetVisionDxf(archive, fileName, options)
        : format === 'dae'
          ? await convertCabinetVisionDae(
              {
                daeName: fileName,
                daeText: new TextDecoder('utf-8').decode(archive),
                readFile: () => null,
              },
              options,
            )
          : await convertCabinetVisionArchive(archive, options);
    result = { ok: true, glb, report };
    // Hand the GLB bytes over instead of copying them.
    if (glb.buffer instanceof ArrayBuffer) transfer.push(glb.buffer);
  } catch (error) {
    result = {
      ok: false,
      userError: error instanceof ImportError,
      message: error instanceof Error ? error.message : String(error),
    };
  }
  parentPort.postMessage(result, transfer);
}

void run();

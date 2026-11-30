import { unzipSync } from 'fflate';
import { ImportError } from './errors.js';

const MAX_FILE_BYTES = 1024 * 1024 * 1024; // 1 GB per file inside the ZIP
const MAX_TOTAL_BYTES = 1.5 * 1024 * 1024 * 1024; // 1.5 GB unpacked in total
const WANTED_FILES = /\.(dae|jpe?g|png)$/i;

export interface ImportArchive {
  /** Path of the .dae inside the ZIP. */
  daeName: string;
  daeBytes: Uint8Array;
  /** Lower-case normalized path → file bytes (images). */
  files: Map<string, Uint8Array>;
}

/** Lower-case, forward slashes, no `./` or leading slash. */
export function normalizePath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '')
    .toLowerCase();
}

const basename = (path: string): string => path.replace(/\\/g, '/').split('/').pop() ?? path;
const dirname = (path: string): string => {
  const parts = path.replace(/\\/g, '/').split('/');
  parts.pop();
  return parts.join('/');
};

/** Unpacks a Cabinet Vision export ZIP (or .vok, which is the same ZIP). */
export function readArchive(bytes: Uint8Array): ImportArchive {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new ImportError(
      'This is not a ZIP file. Upload the Cabinet Vision export ZIP (or its .vok file).',
    );
  }

  let total = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (file) => {
        if (!WANTED_FILES.test(file.name)) return false;
        if (file.originalSize > MAX_FILE_BYTES) {
          throw new ImportError(`"${file.name}" inside the ZIP is too large.`);
        }
        total += file.originalSize;
        if (total > MAX_TOTAL_BYTES) throw new ImportError('The ZIP is too large to import.');
        return true;
      },
    });
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError('The ZIP file is damaged or uses an unsupported format.');
  }

  const daeNames = Object.keys(entries).filter((name) => /\.dae$/i.test(name));
  if (daeNames.length === 0) {
    throw new ImportError(
      'No .dae file was found in the ZIP. Export the design from Cabinet Vision again.',
    );
  }
  // If there are several, use the largest (the design itself).
  daeNames.sort((a, b) => (entries[b]?.length ?? 0) - (entries[a]?.length ?? 0));
  const daeName = daeNames[0] as string;

  const files = new Map<string, Uint8Array>();
  for (const [name, data] of Object.entries(entries)) {
    if (!/\.dae$/i.test(name)) files.set(normalizePath(name), data);
  }
  return { daeName, daeBytes: entries[daeName] as Uint8Array, files };
}

/**
 * Builds a lookup for texture references written in the .dae (e.g. `images\wood.jpg`),
 * relative to the .dae's folder inside the ZIP, falling back to the file name anywhere.
 */
export function archiveResolver(
  files: Map<string, Uint8Array>,
  daeName: string,
): (reference: string) => Uint8Array | null {
  const daeDir = dirname(daeName);
  const byBasename = new Map<string, Uint8Array>();
  for (const [path, data] of files) byBasename.set(basename(path), data);

  return (reference) => {
    const relative = normalizePath(daeDir ? `${daeDir}/${reference}` : reference);
    return files.get(relative) ?? byBasename.get(basename(normalizePath(reference))) ?? null;
  };
}

/** Cleans a file reference from `<init_from>`: URL-decoding, backslashes, `file://`. */
export function cleanReference(reference: string): string {
  let cleaned = reference.trim();
  try {
    cleaned = decodeURIComponent(cleaned);
  } catch {
    // Not URL-encoded — keep as is.
  }
  return cleaned.replace(/\\/g, '/').replace(/^file:\/+/i, '');
}

export function mimeTypeFor(path: string): string | null {
  if (/\.jpe?g$/i.test(path)) return 'image/jpeg';
  if (/\.png$/i.test(path)) return 'image/png';
  return null;
}

export { basename };

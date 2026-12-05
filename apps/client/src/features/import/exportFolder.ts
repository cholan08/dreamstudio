import { zip, type AsyncZippable } from 'fflate';

/**
 * A Cabinet Vision COLLADA export is a folder: the design (.dae) and an `images` folder with
 * its texture pictures. The browser packs the design and the pictures it uses into one ZIP,
 * so the designer can pick (or drop) the folder as it is.
 */
const DAE = /\.dae$/i;
/** Picture types the importer reads (BMP / TGA are converted to PNG on the server). */
export const TEXTURE_IMAGE = /\.(jpe?g|png|bmp|dib|tga|gif|tiff?|webp)$/i;

/** One chosen file with its path inside the chosen folder, e.g. "Kitchen/images/wood.jpg". */
export interface ExportEntry {
  path: string;
  size: number;
  file: File;
}

export interface ExportPlan<T extends { path: string } = ExportEntry> {
  dae: T;
  /** Pictures the design uses that were found among the chosen files. */
  images: T[];
  /** Picture names the design uses that were not found. */
  missing: string[];
  folderName: string;
}

const baseName = (path: string) => path.replace(/\\/g, '/').split('/').pop() ?? path;
const dirName = (path: string) => {
  const parts = path.replace(/\\/g, '/').split('/');
  parts.pop();
  return parts.join('/');
};

/** Files from a file / folder picker, with their folder paths. */
export function entriesFromFileList(fileList: FileList | File[]): ExportEntry[] {
  return [...fileList].map((file) => ({
    file,
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    size: file.size,
  }));
}

/**
 * Files dropped onto the page, including whole folders. Call it inside the drop event:
 * the browser only allows reading the dropped items while the event runs.
 */
export function entriesFromDrop(transfer: DataTransfer): Promise<ExportEntry[]> {
  // Read the item list synchronously; the folders are walked afterwards.
  const roots = [...transfer.items]
    .map((item) => (item.kind === 'file' ? item.webkitGetAsEntry() : null))
    .filter((entry): entry is FileSystemEntry => entry !== null);
  if (roots.length === 0) return Promise.resolve(entriesFromFileList(transfer.files));

  const result: ExportEntry[] = [];
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      result.push({ file, path: `${prefix}${file.name}`, size: file.size });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // readEntries returns the folder in batches until it returns an empty one.
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (batch.length === 0) break;
        for (const child of batch) await walk(child, `${prefix}${entry.name}/`);
      }
    }
  };
  return Promise.all(roots.map((root) => walk(root, ''))).then(() => result);
}

/** The designs (.dae files) among the chosen files, largest first. */
export function designsIn<T extends { path: string; size: number }>(files: T[]): T[] {
  return files.filter((file) => DAE.test(file.path)).sort((a, b) => b.size - a.size);
}

/**
 * Picture files the design refers to, e.g. `<init_from>images\wood.jpg</init_from>`.
 * (Other `<init_from>` values are image IDs without a file extension.)
 */
export function textureReferences(daeText: string): string[] {
  const found = new Set<string>();
  for (const match of daeText.matchAll(/<init_from>\s*([^<]+?)\s*<\/init_from>/g)) {
    let reference = match[1] ?? '';
    try {
      reference = decodeURIComponent(reference);
    } catch {
      // not URL-encoded
    }
    if (TEXTURE_IMAGE.test(reference)) found.add(reference.replace(/\\/g, '/'));
  }
  return [...found];
}

/** Reads the texture references of a (possibly very large) .dae without holding it all as text. */
export async function readTextureReferences(dae: Blob): Promise<string[]> {
  const found = new Set<string>();
  const reader = dae.stream().pipeThrough(new TextDecoderStream()).getReader();
  let carry = '';
  for (;;) {
    const { value, done } = await reader.read();
    const text = carry + (value ?? '');
    for (const reference of textureReferences(text)) found.add(reference);
    if (done) break;
    // Keep the end, in case a tag is split between two pieces.
    carry = text.slice(-400);
  }
  return [...found];
}

/**
 * The pictures a design uses, matched by file name (case-insensitive), preferring files in the
 * design's folder. Without any references, every picture in the design's folder is taken.
 */
export function matchTextures<T extends { path: string }>(
  dae: T,
  files: T[],
  references: string[],
): { images: T[]; missing: string[] } {
  const folder = dirName(dae.path).toLowerCase();
  const inFolder = (file: T) => !folder || file.path.toLowerCase().startsWith(`${folder}/`);
  const pictures = files.filter((file) => TEXTURE_IMAGE.test(file.path));
  if (references.length === 0) return { images: pictures.filter(inFolder), missing: [] };

  const byName = new Map<string, T>();
  // Files outside the design's folder first, so files inside it win.
  for (const file of [...pictures.filter((f) => !inFolder(f)), ...pictures.filter(inFolder)]) {
    byName.set(baseName(file.path).toLowerCase(), file);
  }
  const images = new Set<T>();
  const missing: string[] = [];
  for (const reference of references) {
    const file = byName.get(baseName(reference).toLowerCase());
    if (file) images.add(file);
    else missing.push(baseName(reference));
  }
  return { images: [...images], missing };
}

/** Works out what to upload for one design of the chosen files. */
export async function planExport(entries: ExportEntry[], dae: ExportEntry): Promise<ExportPlan> {
  const references = await readTextureReferences(dae.file);
  const { images, missing } = matchTextures(dae, entries, references);
  const topFolder = dae.path.includes('/') ? dae.path.split('/')[0] : '';
  const folderName = topFolder || baseName(dae.path).replace(DAE, '') || 'design';
  return { dae, images, missing, folderName };
}

/** Packs the design and its pictures into one ZIP (in a background worker). */
export async function zipExport(plan: ExportPlan): Promise<File> {
  const entries: AsyncZippable = {};
  // The design compresses well; pictures are already compressed (stored as they are).
  entries[plan.dae.path] = [new Uint8Array(await plan.dae.file.arrayBuffer()), { level: 6 }];
  for (const image of plan.images) {
    entries[image.path] = [new Uint8Array(await image.file.arrayBuffer()), { level: 0 }];
  }
  const zipped = await new Promise<Uint8Array>((resolve, reject) =>
    zip(entries, (error, data) => (error ? reject(error) : resolve(data))),
  );
  return new File([zipped as Uint8Array<ArrayBuffer>], `${plan.folderName}.zip`, {
    type: 'application/zip',
  });
}

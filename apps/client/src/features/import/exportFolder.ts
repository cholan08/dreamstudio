import { zipSync, type Zippable } from 'fflate';

/** Files of a Cabinet Vision COLLADA export folder that the importer uses. */
const DAE = /\.dae$/i;
const IMAGE = /\.(jpe?g|png)$/i;

export interface ExportFolderFile {
  /** Path inside the chosen folder, e.g. "Kitchen/images/wood.jpg" (browser `webkitRelativePath`). */
  path: string;
  size: number;
}

/**
 * Picks the design (.dae) and its texture images from a chosen export folder.
 * Throws a readable error when there is no design, or several.
 */
export function pickExportFiles<T extends ExportFolderFile>(
  files: T[],
): { dae: T; images: T[]; folderName: string } {
  const daes = files.filter((file) => DAE.test(file.path));
  if (daes.length === 0) {
    throw new Error(
      'This folder has no .dae file. Choose the folder Cabinet Vision exported the COLLADA design to.',
    );
  }
  if (daes.length > 1) {
    throw new Error(
      `This folder has ${daes.length} .dae files (${daes
        .map((file) => file.path.split('/').pop())
        .join(', ')}). Choose the folder of one design.`,
    );
  }
  const dae = daes[0]!;
  const folderName = dae.path.split('/')[0] || 'design';
  return { dae, images: files.filter((file) => IMAGE.test(file.path)), folderName };
}

/**
 * Packs a COLLADA export folder (the .dae + its images) into one ZIP in the browser, so the
 * designer can upload the folder as it is — same as zipping it by hand.
 */
export async function zipExportFolder(fileList: FileList | File[]): Promise<File> {
  const files = [...fileList].map((file) => ({
    file,
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    size: file.size,
  }));
  const { dae, images, folderName } = pickExportFiles(files);
  const entries: Zippable = {};
  // The design compresses well; images are already compressed (stored as they are).
  entries[dae.path] = [new Uint8Array(await dae.file.arrayBuffer()), { level: 6 }];
  for (const image of images) {
    entries[image.path] = [new Uint8Array(await image.file.arrayBuffer()), { level: 0 }];
  }
  const zipped = zipSync(entries);
  return new File([zipped], `${folderName}.zip`, { type: 'application/zip' });
}

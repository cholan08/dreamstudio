import { useEffect, useRef, useState } from 'react';
import { ACCEPTED_IMPORT_EXTENSIONS, type ImportSummary } from '@dreamstudio/shared';
import { useUploadImport } from '../../api/projects';
import { zipExportFolder } from './exportFolder';

interface ImportPanelProps {
  projectId: string;
  hasImports: boolean;
  onImported: (result: ImportSummary) => void;
}

/** Uploads a Cabinet Vision export into the project (as the next version). */
export function ImportPanel({ projectId, hasImports, onImported }: ImportPanelProps) {
  const upload = useUploadImport(projectId);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [packing, setPacking] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const busy = upload.isPending || packing;

  // Folder picking is a browser attribute React does not type.
  useEffect(() => {
    folderInput.current?.setAttribute('webkitdirectory', '');
    folderInput.current?.setAttribute('directory', '');
  }, []);

  const send = (file: File) => {
    setFolderError(null);
    upload.mutate(file, {
      onSuccess: onImported,
      onSettled: () => {
        if (fileInput.current) fileInput.current.value = '';
        if (folderInput.current) folderInput.current.value = '';
      },
    });
  };

  const sendFolder = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFolderError(null);
    upload.reset();
    setPacking(true);
    try {
      send(await zipExportFolder(files));
    } catch (error) {
      setFolderError(error instanceof Error ? error.message : 'The folder could not be read.');
      if (folderInput.current) folderInput.current.value = '';
    } finally {
      setPacking(false);
    }
  };

  const buttonClass = (primary: boolean) =>
    `flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
      busy
        ? 'cursor-wait bg-neutral-300 text-white'
        : primary
          ? 'cursor-pointer bg-accent text-accent-fg shadow-sm hover:brightness-110'
          : 'cursor-pointer border border-neutral-300 text-neutral-700 hover:bg-neutral-50'
    }`;

  return (
    <section>
      <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
        {hasImports ? 'Import updated design' : 'Import design'}
      </h2>
      <p className="mt-1 text-xs text-neutral-500">
        Best: Cabinet Vision <strong>COLLADA</strong> export — choose the export folder (the .dae
        file and its images folder) and it is packed and uploaded with all textures. Also accepted:
        a ZIP of that folder, the .vok file, the .dae alone (no textures), or a 3D DXF.
      </p>
      <div className="mt-3 grid gap-2">
        <label className={buttonClass(true)}>
          {packing
            ? 'Packing the folder…'
            : upload.isPending
              ? 'Importing… (a few seconds)'
              : 'Choose export folder (COLLADA)'}
          <input
            ref={folderInput}
            type="file"
            multiple
            className="hidden"
            disabled={busy}
            onChange={(event) => void sendFolder(event.target.files)}
          />
        </label>
        <label className={buttonClass(false)}>
          Choose file (.zip, .vok, .dae, .dxf)
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED_IMPORT_EXTENSIONS.join(',')}
            className="hidden"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) send(file);
            }}
          />
        </label>
      </div>
      {(folderError ?? upload.error?.message) && (
        <p className="mt-2 text-xs text-red-600">{folderError ?? upload.error?.message}</p>
      )}
    </section>
  );
}

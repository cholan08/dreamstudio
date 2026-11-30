import { useRef } from 'react';
import { ACCEPTED_IMPORT_EXTENSIONS, type ImportSummary } from '@dreamstudio/shared';
import { useUploadImport } from '../../api/projects';

interface ImportPanelProps {
  projectId: string;
  hasImports: boolean;
  onImported: (result: ImportSummary) => void;
}

/** Uploads a Cabinet Vision export into the project (as the next version). */
export function ImportPanel({ projectId, hasImports, onImported }: ImportPanelProps) {
  const upload = useUploadImport(projectId);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    upload.mutate(file, {
      onSuccess: onImported,
      onSettled: () => {
        if (inputRef.current) inputRef.current.value = '';
      },
    });
  };

  return (
    <section>
      <h2 className="text-sm font-semibold text-neutral-900">
        {hasImports ? 'Import updated design' : 'Import design'}
      </h2>
      <p className="mt-1 text-xs text-neutral-500">
        Cabinet Vision export: a ZIP with the .dae file and its images folder, or the .vok file
        (best: with textures), or a 3D DXF (materials come from the layer names).
      </p>
      <label
        className={`mt-3 flex items-center justify-center rounded-md px-3 py-2 text-sm font-medium text-white ${
          upload.isPending
            ? 'cursor-wait bg-neutral-400'
            : 'cursor-pointer bg-neutral-900 hover:bg-neutral-700'
        }`}
      >
        {upload.isPending ? 'Importing… (a few seconds)' : 'Choose file'}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_IMPORT_EXTENSIONS.join(',')}
          className="hidden"
          disabled={upload.isPending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) handleFile(file);
          }}
        />
      </label>
      {upload.error && <p className="mt-2 text-xs text-red-600">{upload.error.message}</p>}
    </section>
  );
}

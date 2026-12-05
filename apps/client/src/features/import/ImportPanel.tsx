import { useEffect, useRef, useState, type DragEvent } from 'react';
import { AlertTriangle, FileUp, FolderUp, Loader2 } from 'lucide-react';
import { ACCEPTED_IMPORT_EXTENSIONS, type ImportSummary } from '@dreamstudio/shared';
import { useUploadImport } from '../../api/projects';
import { cx } from '../../components/ui';
import {
  designsIn,
  entriesFromDrop,
  entriesFromFileList,
  planExport,
  zipExport,
  type ExportEntry,
  type ExportPlan,
} from './exportFolder';

interface ImportPanelProps {
  projectId: string;
  hasImports: boolean;
  onImported: (result: ImportSummary) => void;
}

type Stage =
  | { kind: 'idle' }
  | { kind: 'choose'; entries: ExportEntry[]; designs: ExportEntry[] }
  | { kind: 'checking' }
  | { kind: 'missing'; plan: ExportPlan }
  | { kind: 'loose'; file: File }
  | { kind: 'packing' }
  | { kind: 'uploading'; fraction: number };

const READY_FILE = /\.(zip|vok|dxf)$/i;
const sizeLabel = (bytes: number) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;

/**
 * Brings a Cabinet Vision export into the project (as the next version). Best: the COLLADA
 * export folder — dropped or chosen — so the design's texture pictures come along.
 */
export function ImportPanel({ projectId, hasImports, onImported }: ImportPanelProps) {
  const upload = useUploadImport(projectId);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const busy = stage.kind === 'checking' || stage.kind === 'packing' || stage.kind === 'uploading';

  // Folder picking is a browser attribute React does not type.
  useEffect(() => {
    folderInput.current?.setAttribute('webkitdirectory', '');
    folderInput.current?.setAttribute('directory', '');
  }, []);

  const send = (file: File) => {
    setError(null);
    setStage({ kind: 'uploading', fraction: 0 });
    upload.mutate(
      { file, onProgress: (fraction) => setStage({ kind: 'uploading', fraction }) },
      {
        onSuccess: (result) => {
          setStage({ kind: 'idle' });
          onImported(result);
        },
        onError: (err) => {
          setStage({ kind: 'idle' });
          setError(err.message);
        },
      },
    );
  };

  const packAndSend = async (plan: ExportPlan) => {
    setStage({ kind: 'packing' });
    try {
      send(await zipExport(plan));
    } catch (err) {
      setStage({ kind: 'idle' });
      setError(err instanceof Error ? err.message : 'The folder could not be packed.');
    }
  };

  const prepare = async (entries: ExportEntry[], dae: ExportEntry) => {
    setStage({ kind: 'checking' });
    try {
      const plan = await planExport(entries, dae);
      if (plan.missing.length > 0) setStage({ kind: 'missing', plan });
      else await packAndSend(plan);
    } catch (err) {
      setStage({ kind: 'idle' });
      setError(err instanceof Error ? err.message : 'The design could not be read.');
    }
  };

  /** Whatever was chosen or dropped: a folder, a ZIP / .vok / .dxf, or a loose .dae. */
  const handle = (entries: ExportEntry[]) => {
    setError(null);
    if (entries.length === 0) return;
    const designs = designsIn(entries);
    if (designs.length === 0) {
      const ready = entries.find((entry) => READY_FILE.test(entry.path));
      if (ready) send(ready.file);
      else {
        setError(
          'No design found. Choose the folder Cabinet Vision exported (with the .dae file), or a .zip, .vok or .dxf file.',
        );
      }
      return;
    }
    // A .dae on its own, without its pictures.
    if (entries.length === 1) {
      setStage({ kind: 'loose', file: designs[0]!.file });
      return;
    }
    if (designs.length > 1) setStage({ kind: 'choose', entries, designs });
    else void prepare(entries, designs[0]!);
  };

  const onDrop = async (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    handle(await entriesFromDrop(event.dataTransfer));
  };

  return (
    <section
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => void onDrop(event)}
      className={cx(
        'space-y-3 rounded-xl border-2 border-dashed p-3 transition',
        dragging ? 'border-accent bg-accent-soft' : 'border-neutral-300',
      )}
    >
      <div>
        <h3 className="text-sm font-semibold text-neutral-900">
          {hasImports ? 'Import an updated design' : 'Import the design'}
        </h3>
        <p className="mt-0.5 text-xs text-neutral-500">
          Drop the Cabinet Vision <strong>COLLADA export folder</strong> here (the .dae with its
          images folder) — or choose it. A .zip, .vok or 3D .dxf works too.
        </p>
      </div>

      {stage.kind === 'idle' && (
        <div className="grid gap-2">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110">
            <FolderUp size={16} /> Choose export folder
            <input
              ref={folderInput}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => {
                handle(entriesFromFileList(event.target.files ?? []));
                event.target.value = '';
              }}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50">
            <FileUp size={16} /> Choose a file
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPTED_IMPORT_EXTENSIONS.join(',')}
              className="hidden"
              onChange={(event) => {
                handle(entriesFromFileList(event.target.files ?? []));
                event.target.value = '';
              }}
            />
          </label>
        </div>
      )}

      {stage.kind === 'choose' && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-800">
            This folder has {stage.designs.length} designs. Which one?
          </p>
          <ul className="max-h-48 space-y-1 overflow-y-auto">
            {stage.designs.map((design) => (
              <li key={design.path}>
                <button
                  type="button"
                  onClick={() => void prepare(stage.entries, design)}
                  className="w-full truncate rounded-lg border border-neutral-200 px-2.5 py-1.5 text-left text-xs text-neutral-800 hover:border-accent hover:bg-accent-soft"
                  title={design.path}
                >
                  {design.path} <span className="text-neutral-400">· {sizeLabel(design.size)}</span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setStage({ kind: 'idle' })}
            className="text-xs underline text-neutral-500"
          >
            Cancel
          </button>
        </div>
      )}

      {stage.kind === 'missing' && (
        <div className="space-y-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-700">
          <p className="flex items-start gap-1.5 font-medium">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            {stage.plan.missing.length} picture(s) the design uses are not in this folder.
          </p>
          <p className="break-words">
            {stage.plan.missing.slice(0, 6).join(', ')}
            {stage.plan.missing.length > 6 ? ', …' : ''}
          </p>
          <p>
            Those materials will show their colour instead. Choose the folder that also holds the
            images folder, or import anyway.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void packAndSend(stage.plan)}
              className="rounded-md bg-white px-2.5 py-1 font-medium text-neutral-800 shadow-sm hover:bg-neutral-50"
            >
              Import anyway
            </button>
            <button type="button" onClick={() => setStage({ kind: 'idle' })} className="underline">
              Cancel
            </button>
          </div>
        </div>
      )}

      {stage.kind === 'loose' && (
        <div className="space-y-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-700">
          <p className="flex items-start gap-1.5 font-medium">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            This is only the .dae file — its texture pictures are not included.
          </p>
          <p>
            For wood grain, stone and tiles, choose the whole <strong>export folder</strong> (the
            .dae and its images folder) instead.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setStage({ kind: 'idle' });
                folderInput.current?.click();
              }}
              className="rounded-md bg-accent px-2.5 py-1 font-medium text-accent-fg shadow-sm"
            >
              Choose the folder
            </button>
            <button
              type="button"
              onClick={() => send(stage.file)}
              className="rounded-md bg-white px-2.5 py-1 font-medium text-neutral-800 shadow-sm hover:bg-neutral-50"
            >
              Import without pictures
            </button>
          </div>
        </div>
      )}

      {(stage.kind === 'checking' || stage.kind === 'packing' || stage.kind === 'uploading') && (
        <ImportProgress stage={stage} />
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
    </section>
  );
}

/** Reading → packing → uploading (with %) → converting on the server. */
function ImportProgress({ stage }: { stage: Stage }) {
  const converting = stage.kind === 'uploading' && stage.fraction >= 1;
  const label =
    stage.kind === 'checking'
      ? 'Reading the design…'
      : stage.kind === 'packing'
        ? 'Packing the design and its pictures…'
        : converting
          ? 'Converting on the server (a few seconds)…'
          : `Uploading… ${Math.round((stage.kind === 'uploading' ? stage.fraction : 0) * 100)}%`;
  const fraction = stage.kind === 'uploading' && !converting ? stage.fraction : null;
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-xs font-medium text-neutral-800">
        <Loader2 size={14} className="animate-spin" /> {label}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-neutral-200">
        <div
          className={cx(
            'h-full rounded-full bg-accent transition-[width]',
            fraction === null && 'w-1/3 animate-pulse',
          )}
          style={fraction === null ? undefined : { width: `${Math.max(3, fraction * 100)}%` }}
        />
      </div>
      <ol className="flex justify-between text-[10px] text-neutral-400">
        {['Read', 'Pack', 'Upload', 'Convert'].map((step, index) => {
          const current =
            stage.kind === 'checking' ? 0 : stage.kind === 'packing' ? 1 : converting ? 3 : 2;
          return (
            <li key={step} className={cx(index <= current && 'font-semibold text-accent')}>
              {index + 1}. {step}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

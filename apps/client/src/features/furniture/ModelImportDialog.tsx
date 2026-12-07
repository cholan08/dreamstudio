import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ExternalLink, FileUp, Loader2, Package, X } from 'lucide-react';
import {
  MODEL_CATEGORY_LABELS,
  modelCategorySchema,
  modelInputSchema,
  type LibraryModel,
  type ModelCategory,
} from '@dreamstudio/shared';
import { useSaveFurniture } from '../../api/furniture';
import { cx } from '../../components/ui';
import { convertModel, guessCategory, MODEL_FILE_TYPES, type ConvertedModel } from './modelConvert';

const WAREHOUSE_URL = 'https://3dwarehouse.sketchup.com';
/** What the 3D Warehouse terms allow, recorded with every model from there. */
const WAREHOUSE_LICENSE = '3D Warehouse General Model License — use inside our designs only';

type Source = 'warehouse' | 'file';

const INPUT =
  'h-9 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft';

/**
 * Adds a 3D model to the company library (admins): from 3D Warehouse (download the COLLADA
 * file there, drop it here) or from a file. The model is converted to GLB in the browser.
 */
export function ModelImportDialog({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  /** Called with the new library model (e.g. to place it right away). */
  onAdded?: (model: LibraryModel) => void;
}) {
  const save = useSaveFurniture();
  const fileInput = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Source>('warehouse');
  const [converting, setConverting] = useState(false);
  const [converted, setConverted] = useState<ConvertedModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pageUrl, setPageUrl] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: 'SEATING' as ModelCategory,
    source: '',
    license: '',
  });
  const thumbnailUrl = useMemo(
    () => (converted?.thumbnail ? URL.createObjectURL(converted.thumbnail) : null),
    [converted],
  );
  useEffect(
    () => () => {
      if (thumbnailUrl) URL.revokeObjectURL(thumbnailUrl);
    },
    [thumbnailUrl],
  );

  const read = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setConverting(true);
    try {
      const result = await convertModel(files);
      setConverted(result);
      setForm((current) => ({
        ...current,
        name: current.name || result.name,
        category: current.name ? current.category : guessCategory(result.name),
        source:
          source === 'warehouse'
            ? `3D Warehouse${pageUrl.trim() ? `: ${pageUrl.trim()}` : ''}`
            : current.source,
        license: source === 'warehouse' ? WAREHOUSE_LICENSE : current.license,
      }));
    } catch (err) {
      setConverted(null);
      setError(err instanceof Error ? err.message : 'The model could not be read.');
    } finally {
      setConverting(false);
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void read([...event.dataTransfer.files]);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!converted) return;
    const parsed = modelInputSchema.safeParse({ ...form, archived: false });
    if (!parsed.success) {
      setError(parsed.error.issues.map((issue) => issue.message).join(' '));
      return;
    }
    save.mutate(
      { data: parsed.data, file: converted.glb, thumbnail: converted.thumbnail ?? undefined },
      {
        onSuccess: (model) => {
          onAdded?.(model);
          onClose();
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <form
        onSubmit={submit}
        className="flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-pop"
      >
        <header className="flex items-center justify-between border-b border-neutral-200 px-5 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
            <Package size={16} /> Add a 3D model
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </header>

        <div className="space-y-5 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['warehouse', '3D Warehouse', 'SketchUp’s free model library'],
                ['file', 'A file', 'GLB, glTF, COLLADA, OBJ, FBX'],
              ] as const
            ).map(([id, title, text]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSource(id)}
                className={cx(
                  'rounded-xl border p-3 text-left transition',
                  source === id
                    ? 'border-accent bg-accent-soft ring-1 ring-accent'
                    : 'border-neutral-200 hover:border-neutral-400',
                )}
              >
                <span className="block text-sm font-medium text-neutral-900">{title}</span>
                <span className="block text-xs text-neutral-500">{text}</span>
              </button>
            ))}
          </div>

          {source === 'warehouse' && (
            <ol className="space-y-2 rounded-xl bg-neutral-100 p-3 text-xs text-neutral-700">
              <li>
                <strong>1.</strong> Open 3D Warehouse and find a model{' '}
                <a
                  href={WAREHOUSE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-accent underline"
                >
                  Open 3D Warehouse <ExternalLink size={12} />
                </a>
              </li>
              <li>
                <strong>2.</strong> Click <em>Download</em> and choose <strong>Collada File</strong>{' '}
                (a .zip). SketchUp (.skp) files cannot be read in the browser.
              </li>
              <li>
                <strong>3.</strong> Paste the model’s page address (for the licence record) and drop
                the downloaded file below.
                <input
                  value={pageUrl}
                  onChange={(event) => setPageUrl(event.target.value)}
                  placeholder="https://3dwarehouse.sketchup.com/model/…"
                  className={cx(INPUT, 'mt-2 h-8 text-xs')}
                />
              </li>
              <li className="text-neutral-500">
                3D Warehouse models may be used inside our designs, images and videos — not passed
                on as separate model files.
              </li>
            </ol>
          )}

          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cx(
              'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition',
              dragging ? 'border-accent bg-accent-soft' : 'border-neutral-300',
            )}
          >
            {converting ? (
              <p className="flex items-center gap-2 text-sm text-neutral-600">
                <Loader2 size={16} className="animate-spin" /> Reading the model…
              </p>
            ) : converted ? (
              <div className="flex items-center gap-3 text-left">
                {thumbnailUrl && (
                  <img
                    src={thumbnailUrl}
                    alt=""
                    className="h-20 w-20 rounded-lg bg-neutral-100 object-contain"
                  />
                )}
                <div className="text-xs text-neutral-600">
                  <p className="text-sm font-medium text-neutral-900">{converted.name}</p>
                  <p>
                    {converted.format} ·{' '}
                    {converted.sizeM.map((value) => (value * 1000).toFixed(0)).join(' × ')} mm (W ×
                    H × D)
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    className="mt-1 underline"
                  >
                    Choose another file
                  </button>
                </div>
              </div>
            ) : (
              <>
                <FileUp size={22} className="text-neutral-400" />
                <p className="mt-2 text-sm text-neutral-700">Drop the model file here</p>
                <p className="text-xs text-neutral-500">
                  .zip from 3D Warehouse, .dae, .glb, .gltf, .obj (+ .mtl), .fbx
                </p>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="mt-3 inline-flex h-8 items-center rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-800 shadow-sm hover:bg-neutral-50"
                >
                  Choose file(s)
                </button>
              </>
            )}
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={MODEL_FILE_TYPES}
              className="hidden"
              onChange={(event) => {
                void read([...(event.target.files ?? [])]);
                event.target.value = '';
              }}
            />
          </div>

          {converted?.warnings.map((warning) => (
            <p key={warning} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
              {warning}
            </p>
          ))}

          {converted && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-neutral-700">Name</span>
                <input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  className={cx(INPUT, 'mt-1.5')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-neutral-700">Category</span>
                <select
                  value={form.category}
                  onChange={(event) =>
                    setForm({ ...form, category: modelCategorySchema.parse(event.target.value) })
                  }
                  className={cx(INPUT, 'mt-1.5')}
                >
                  {modelCategorySchema.options.map((category) => (
                    <option key={category} value={category}>
                      {MODEL_CATEGORY_LABELS[category]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-neutral-700">Source</span>
                <input
                  value={form.source}
                  onChange={(event) => setForm({ ...form, source: event.target.value })}
                  placeholder="Where it comes from"
                  className={cx(INPUT, 'mt-1.5')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-neutral-700">Licence</span>
                <input
                  value={form.license}
                  onChange={(event) => setForm({ ...form, license: event.target.value })}
                  placeholder="e.g. CC0, purchased (licence name)"
                  className={cx(INPUT, 'mt-1.5')}
                />
              </label>
            </div>
          )}

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <footer className="flex justify-end gap-2 border-t border-neutral-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg px-4 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!converted || save.isPending}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {save.isPending && <Loader2 size={14} className="animate-spin" />}
            Add to the library
          </button>
        </footer>
      </form>
    </div>
  );
}

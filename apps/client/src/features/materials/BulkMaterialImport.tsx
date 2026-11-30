import { useEffect, useRef, useState } from 'react';
import {
  ACCEPTED_TEXTURE_TYPES,
  MATERIAL_CATEGORY_LABELS,
  materialCategorySchema,
  materialInputSchema,
  normalizeDecorCode,
  type LibraryMaterial,
  type MaterialCategory,
} from '@dreamstudio/shared';
import { useSaveMaterial } from '../../api/materials';
import { Field } from '../../components/Field';
import { parseDecorFileName, shrinkImage } from './bulkImport';

type RowStatus = 'ready' | 'exists' | 'saving' | 'done' | 'error';

interface Row {
  key: string;
  file: File;
  previewUrl: string;
  code: string;
  name: string;
  include: boolean;
  status: RowStatus;
  error?: string;
}

const STATUS_LABELS: Record<RowStatus, string> = {
  ready: '',
  exists: 'Already in the library',
  saving: 'Adding…',
  done: 'Added',
  error: 'Failed',
};

/**
 * Adds many library materials at once from supplier decor images (e.g. a catalogue's
 * full-sheet scans). Code and name come from each file name; the rest is shared.
 */
export function BulkMaterialImport({
  existing,
  onDone,
}: {
  existing: LibraryMaterial[];
  onDone: () => void;
}) {
  const save = useSaveMaterial();
  const [rows, setRows] = useState<Row[]>([]);
  const [common, setCommon] = useState({
    brand: '',
    category: 'LAMINATE' as MaterialCategory,
    widthMm: 1220,
    heightMm: 2440,
    roughness: 0.6,
    source: '',
    license: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const urls = useRef<string[]>([]);

  useEffect(
    () => () => {
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const existingCodes = new Set(existing.filter((m) => m.code).map((m) => m.code!));
  const setRow = (key: string, patch: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const next: Row[] = [...files].map((file, index) => {
      const { code, name } = parseDecorFileName(file.name);
      const previewUrl = URL.createObjectURL(file);
      urls.current.push(previewUrl);
      const exists = Boolean(code && existingCodes.has(code));
      return {
        key: `${file.name}-${file.size}-${index}-${Date.now()}`,
        file,
        previewUrl,
        code: code ?? '',
        name,
        include: !exists,
        status: exists ? 'exists' : 'ready',
      };
    });
    setRows((current) => [...current, ...next]);
  };

  const toAdd = rows.filter((row) => row.include && row.status !== 'done');

  const run = async () => {
    setError(null);
    for (const row of toAdd) {
      const parsed = materialInputSchema.safeParse({
        name: row.name,
        category: common.category,
        code: row.code,
        brand: common.brand,
        color: '#ffffff',
        roughness: common.roughness,
        metalness: 0,
        widthMm: common.widthMm,
        heightMm: common.heightMm,
        source: common.source,
        license: common.license,
      });
      if (!parsed.success) {
        setError(parsed.error.issues.map((issue) => issue.message).join(' '));
        return;
      }
    }
    setRunning(true);
    for (const row of toAdd) {
      setRow(row.key, { status: 'saving', error: undefined });
      try {
        const color = await shrinkImage(row.file);
        await save.mutateAsync({
          data: materialInputSchema.parse({
            name: row.name,
            category: common.category,
            code: row.code,
            brand: common.brand,
            color: '#ffffff',
            roughness: common.roughness,
            metalness: 0,
            widthMm: common.widthMm,
            heightMm: common.heightMm,
            source: common.source,
            license: common.license,
          }),
          files: { color },
        });
        setRow(row.key, { status: 'done', include: false });
      } catch (err) {
        setRow(row.key, {
          status: 'error',
          error: err instanceof Error ? err.message : 'Could not add it.',
        });
      }
    }
    setRunning(false);
  };

  const set = <K extends keyof typeof common>(key: K, value: (typeof common)[K]) =>
    setCommon((current) => ({ ...current, [key]: value }));

  return (
    <div className="space-y-5 rounded-xl border border-neutral-200 bg-white p-5 shadow-card">
      <div>
        <h2 className="text-sm font-semibold text-neutral-900">Add many from a catalogue</h2>
        <p className="text-xs text-neutral-500">
          Choose the supplier's decor images. Name the files like “6467 SF - Walnut Natural.jpg”:
          the decor code and name are read from the file name (you can change them below). Parts
          whose Cabinet Vision material or DXF layer contains the code then show the decor
          automatically.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field
          label="Brand"
          name="brand"
          placeholder="e.g. Merino"
          value={common.brand}
          onChange={(e) => set('brand', e.target.value)}
        />
        <label className="block">
          <span className="text-xs font-medium text-neutral-700">Category</span>
          <select
            value={common.category}
            onChange={(e) => set('category', materialCategorySchema.parse(e.target.value))}
            className="mt-1.5 h-9 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
          >
            {materialCategorySchema.options.map((category) => (
              <option key={category} value={category}>
                {MATERIAL_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-neutral-700">
            Shine: {common.roughness.toFixed(2)} (0 = gloss, 1 = matte)
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={common.roughness}
            onChange={(e) => set('roughness', Number(e.target.value))}
            className="mt-3 w-full"
          />
        </label>
        <Field
          label="Real width of one image (mm)"
          name="widthMm"
          type="number"
          value={common.widthMm}
          onChange={(e) => set('widthMm', Number(e.target.value))}
        />
        <Field
          label="Real height of one image (mm)"
          name="heightMm"
          type="number"
          value={common.heightMm}
          onChange={(e) => set('heightMm', Number(e.target.value))}
        />
        <div />
        <Field
          label="Source"
          name="source"
          placeholder="e.g. Merino Laminates Play catalogue 2025"
          value={common.source}
          onChange={(e) => set('source', e.target.value)}
        />
        <Field
          label="Licence"
          name="license"
          placeholder="e.g. Supplier decor images, used with permission"
          value={common.license}
          onChange={(e) => set('license', e.target.value)}
        />
      </div>
      <p className="-mt-2 text-xs text-neutral-500">
        Full laminate sheet scans are usually 1220 × 2440 mm. Only use images the supplier allows us
        to use in the app.
      </p>

      <input
        type="file"
        multiple
        accept={ACCEPTED_TEXTURE_TYPES.join(',')}
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
        className="text-xs"
      />

      {rows.length > 0 && (
        <div className="max-h-96 overflow-y-auto rounded-md border border-neutral-200">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-neutral-50 text-left text-neutral-500">
              <tr>
                <th className="w-8 p-2" />
                <th className="w-14 p-2">Image</th>
                <th className="w-32 p-2">Decor code</th>
                <th className="p-2">Name</th>
                <th className="w-40 p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const normalized = normalizeDecorCode(row.code);
                const duplicate = normalized !== null && existingCodes.has(normalized);
                return (
                  <tr key={row.key} className="border-t border-neutral-100">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        checked={row.include}
                        disabled={running || row.status === 'done'}
                        onChange={(e) => setRow(row.key, { include: e.target.checked })}
                      />
                    </td>
                    <td className="p-2">
                      <img src={row.previewUrl} alt="" className="h-10 w-10 rounded object-cover" />
                    </td>
                    <td className="p-2">
                      <input
                        value={row.code}
                        disabled={running || row.status === 'done'}
                        onChange={(e) => setRow(row.key, { code: e.target.value })}
                        className="h-7 w-full rounded-md border border-neutral-300 bg-white px-1.5 focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        value={row.name}
                        disabled={running || row.status === 'done'}
                        onChange={(e) => setRow(row.key, { name: e.target.value })}
                        className="h-7 w-full rounded-md border border-neutral-300 bg-white px-1.5 focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
                      />
                    </td>
                    <td
                      className={`p-2 ${row.status === 'error' ? 'text-red-600' : 'text-neutral-500'}`}
                    >
                      {row.error ??
                        (row.status === 'ready' && duplicate
                          ? 'Code already in the library'
                          : STATUS_LABELS[row.status])}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={running || toAdd.length === 0}
          onClick={() => void run()}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {running ? 'Adding…' : `Add ${toAdd.length} material${toAdd.length === 1 ? '' : 's'}`}
        </button>
        <button
          type="button"
          disabled={running}
          onClick={onDone}
          className="inline-flex h-9 items-center rounded-lg px-4 text-sm font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
        >
          Close
        </button>
      </div>
    </div>
  );
}

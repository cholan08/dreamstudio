import { useState, type FormEvent } from 'react';
import {
  ACCEPTED_TEXTURE_TYPES,
  MATERIAL_CATEGORY_LABELS,
  materialCategorySchema,
  materialInputSchema,
  TEXTURE_MAP_KINDS,
  type LibraryMaterial,
  type MaterialCategory,
  type TextureMapKind,
} from '@dreamstudio/shared';
import { Field } from '../../components/Field';
import { useSaveMaterial } from '../../api/materials';

const MAP_LABELS: Record<TextureMapKind, { label: string; hint: string }> = {
  color: { label: 'Colour image', hint: 'The picture of the surface (wood grain, stone…).' },
  normal: {
    label: 'Normal map (optional)',
    hint: 'Fine surface relief. Usually a purple-blue image.',
  },
  roughness: {
    label: 'Roughness map (optional)',
    hint: 'Grey image: dark = shiny, light = matte.',
  },
};

interface MaterialFormProps {
  material?: LibraryMaterial;
  onDone: () => void;
}

/** Add or edit a library material (admins). */
export function MaterialForm({ material, onDone }: MaterialFormProps) {
  const save = useSaveMaterial();
  const [form, setForm] = useState({
    name: material?.name ?? '',
    category: (material?.category ?? 'WOOD') as MaterialCategory,
    code: material?.code ?? '',
    brand: material?.brand ?? '',
    color: material?.color ?? '#ffffff',
    roughness: material?.roughness ?? 0.6,
    metalness: material?.metalness ?? 0,
    widthMm: material?.widthMm ?? 1000,
    heightMm: material?.heightMm ?? 1000,
    source: material?.source ?? '',
    license: material?.license ?? '',
    archived: material?.archived ?? false,
  });
  const [files, setFiles] = useState<Partial<Record<TextureMapKind, File>>>({});
  const [removeMaps, setRemoveMaps] = useState<TextureMapKind[]>([]);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = materialInputSchema.safeParse({ ...form, removeMaps });
    if (!parsed.success) {
      setError(parsed.error.issues.map((issue) => issue.message).join(' '));
      return;
    }
    setError(null);
    save.mutate(
      { id: material?.id, data: parsed.data, files },
      { onSuccess: onDone, onError: (err) => setError(err.message) },
    );
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-5 rounded-xl border border-neutral-200 bg-white p-5 shadow-card"
    >
      <h2 className="text-sm font-semibold text-neutral-900">
        {material ? `Edit “${material.name}”` : 'Add a material'}
      </h2>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Name"
          name="name"
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
        />
        <label className="block">
          <span className="text-xs font-medium text-neutral-700">Category</span>
          <select
            value={form.category}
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
        <Field
          label="Decor code (optional)"
          name="code"
          placeholder="e.g. 6467 SF"
          value={form.code}
          onChange={(e) => set('code', e.target.value)}
        />
        <Field
          label="Brand (optional)"
          name="brand"
          placeholder="e.g. Merino"
          value={form.brand}
          onChange={(e) => set('brand', e.target.value)}
        />
        <Field
          label="Real width of one image (mm)"
          name="widthMm"
          type="number"
          min={10}
          value={form.widthMm}
          onChange={(e) => set('widthMm', Number(e.target.value))}
        />
        <Field
          label="Real height of one image (mm)"
          name="heightMm"
          type="number"
          min={10}
          value={form.heightMm}
          onChange={(e) => set('heightMm', Number(e.target.value))}
        />
      </div>
      <p className="-mt-2 text-xs text-neutral-500">
        Decor code: the supplier's code as it appears in Cabinet Vision material or layer names
        (e.g. “6467 SF”) — parts with that code then show this material automatically. Size: how big
        one copy of the image is in reality — e.g. a full laminate sheet scan is 1220 × 2440 mm.
        This makes grain and tiles appear at the right size.
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="text-xs font-medium text-neutral-700">Colour / tint</span>
          <input
            type="color"
            value={form.color}
            onChange={(e) => set('color', e.target.value)}
            className="mt-1 h-9 w-full cursor-pointer rounded-md border border-neutral-300"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-neutral-700">
            Roughness {form.roughness.toFixed(2)} (0 = mirror, 1 = matte)
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={form.roughness}
            onChange={(e) => set('roughness', Number(e.target.value))}
            className="mt-3 w-full"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-neutral-700">
            Metal {form.metalness.toFixed(2)} (1 = metal)
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={form.metalness}
            onChange={(e) => set('metalness', Number(e.target.value))}
            className="mt-3 w-full"
          />
        </label>
      </div>
      <p className="-mt-2 text-xs text-neutral-500">
        With a colour image, the colour tints it — keep it white for the image's own colours.
      </p>

      <div className="space-y-3">
        {TEXTURE_MAP_KINDS.map((kind) => (
          <div key={kind}>
            <span className="text-xs font-medium text-neutral-700">{MAP_LABELS[kind].label}</span>
            <p className="text-xs text-neutral-500">{MAP_LABELS[kind].hint}</p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept={ACCEPTED_TEXTURE_TYPES.join(',')}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setFiles((current) => ({ ...current, [kind]: file }));
                }}
                className="text-xs"
              />
              {material?.maps[kind] && !files[kind] && (
                <label className="flex items-center gap-1 text-xs text-neutral-600">
                  <input
                    type="checkbox"
                    checked={removeMaps.includes(kind)}
                    onChange={(e) =>
                      setRemoveMaps((current) =>
                        e.target.checked ? [...current, kind] : current.filter((k) => k !== kind),
                      )
                    }
                  />
                  Remove the current image
                </label>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Source (where it comes from)"
          name="source"
          placeholder="e.g. ambientCG Wood049, or Supplier X"
          value={form.source}
          onChange={(e) => set('source', e.target.value)}
        />
        <Field
          label="Licence"
          name="license"
          placeholder="e.g. CC0, or Purchased (licence name)"
          value={form.license}
          onChange={(e) => set('license', e.target.value)}
        />
      </div>
      <p className="-mt-2 text-xs text-neutral-500">
        Only use images we may use commercially inside a web app (CC0, or a paid licence that allows
        it).
      </p>

      {material && (
        <label className="flex items-center gap-2 text-xs text-neutral-700">
          <input
            type="checkbox"
            checked={form.archived}
            onChange={(e) => set('archived', e.target.checked)}
          />
          Archived — not offered any more (designs that use it keep it)
        </label>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={save.isPending}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {save.isPending ? 'Saving…' : material ? 'Save changes' : 'Add material'}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="inline-flex h-9 items-center rounded-lg px-4 text-sm font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

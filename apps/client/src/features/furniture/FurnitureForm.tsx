import { useState, type FormEvent } from 'react';
import {
  ACCEPTED_THUMBNAIL_TYPES,
  MODEL_CATEGORY_LABELS,
  modelCategorySchema,
  modelInputSchema,
  type LibraryModel,
  type ModelCategory,
} from '@dreamstudio/shared';
import { useSaveFurniture } from '../../api/furniture';
import { Field } from '../../components/Field';
import { formatModelSize } from './ModelThumbnail';

interface FurnitureFormProps {
  model?: LibraryModel;
  onDone: () => void;
}

/** Add or edit a library model (admins). */
export function FurnitureForm({ model, onDone }: FurnitureFormProps) {
  const save = useSaveFurniture();
  const [form, setForm] = useState({
    name: model?.name ?? '',
    category: (model?.category ?? 'SEATING') as ModelCategory,
    source: model?.source ?? '',
    license: model?.license ?? '',
    archived: model?.archived ?? false,
  });
  const [file, setFile] = useState<File | undefined>();
  const [thumbnail, setThumbnail] = useState<File | undefined>();
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = modelInputSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues.map((issue) => issue.message).join(' '));
      return;
    }
    if (!model && !file) {
      setError('Choose a 3D model file (.glb).');
      return;
    }
    setError(null);
    save.mutate(
      { id: model?.id, data: parsed.data, file, thumbnail },
      { onSuccess: onDone, onError: (err) => setError(err.message) },
    );
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-5 rounded-xl border border-neutral-200 bg-white p-5 shadow-card"
    >
      <h2 className="text-sm font-semibold text-neutral-900">
        {model ? `Edit “${model.name}”` : 'Add a 3D model'}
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
            onChange={(e) => set('category', modelCategorySchema.parse(e.target.value))}
            className="mt-1.5 h-9 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
          >
            {modelCategorySchema.options.map((category) => (
              <option key={category} value={category}>
                {MODEL_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div>
        <span className="text-xs font-medium text-neutral-700">
          3D model (.glb){model && ' — leave empty to keep the current file'}
        </span>
        <p className="text-xs text-neutral-500">
          Binary glTF in real size (metres). The size is measured from the file
          {model && ` — now ${formatModelSize(model)}`}.
        </p>
        <input
          type="file"
          accept=".glb,model/gltf-binary"
          onChange={(e) => setFile(e.target.files?.[0])}
          className="mt-1 text-xs"
        />
      </div>

      <div>
        <span className="text-xs font-medium text-neutral-700">Preview image (optional)</span>
        <p className="text-xs text-neutral-500">Shown in the library. JPG, PNG, or WebP.</p>
        <input
          type="file"
          accept={ACCEPTED_THUMBNAIL_TYPES.join(',')}
          onChange={(e) => setThumbnail(e.target.files?.[0])}
          className="mt-1 text-xs"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Source (where it comes from)"
          name="source"
          placeholder="e.g. Poly Haven ArmChair_01, or Supplier X"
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
        Only use models we may use commercially inside a web app (CC0, or a paid licence that allows
        it).
      </p>

      {model && (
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
          {save.isPending ? 'Saving…' : model ? 'Save changes' : 'Add model'}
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

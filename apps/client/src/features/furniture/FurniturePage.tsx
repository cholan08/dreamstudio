import { useState } from 'react';
import { MODEL_CATEGORY_LABELS, type CurrentUser, type LibraryModel } from '@dreamstudio/shared';
import { useFurniture } from '../../api/furniture';
import { FurnitureForm } from './FurnitureForm';
import { formatModelSize, ModelThumbnail } from './ModelThumbnail';

/** The company's furniture library (3D models). Admins add and edit; everyone can browse. */
export function FurniturePage({ me }: { me: CurrentUser }) {
  const { data: models, isPending, error } = useFurniture();
  // null = no form, 'new' = add form, otherwise the model being edited
  const [editing, setEditing] = useState<LibraryModel | 'new' | null>(null);
  const isAdmin = me.role === 'admin';

  const byCategory = new Map<string, LibraryModel[]>();
  for (const model of models ?? []) {
    const label = MODEL_CATEGORY_LABELS[model.category];
    byCategory.set(label, [...(byCategory.get(label) ?? []), model]);
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-neutral-900">Furniture</h1>
            <p className="text-sm text-neutral-500">
              3D models designers place in their rooms — furniture, lamps, plants, decor.
            </p>
          </div>
          {isAdmin && editing === null && (
            <button
              type="button"
              onClick={() => setEditing('new')}
              className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
            >
              Add model
            </button>
          )}
        </div>

        {editing !== null && (
          <FurnitureForm
            key={editing === 'new' ? 'new' : editing.id}
            model={editing === 'new' ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        )}

        {isPending && <p className="text-sm text-neutral-500">Loading models…</p>}
        {error && <p className="text-sm text-red-600">{error.message}</p>}
        {models && models.length === 0 && (
          <p className="text-sm text-neutral-500">
            The library is empty.{' '}
            {isAdmin ? 'Add the first model above.' : 'An admin can add models.'}
          </p>
        )}

        {[...byCategory.entries()].map(([label, items]) => (
          <section key={label}>
            <h2 className="text-sm font-semibold text-neutral-900">{label}</h2>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((model) => (
                <button
                  key={model.id}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => setEditing(model)}
                  className={`rounded-lg border border-neutral-200 bg-white p-2 text-left ${
                    isAdmin ? 'hover:border-neutral-400' : 'cursor-default'
                  } ${model.archived ? 'opacity-50' : ''}`}
                >
                  <ModelThumbnail model={model} size="h-32 w-full" />
                  <p className="mt-2 truncate text-sm font-medium text-neutral-900">{model.name}</p>
                  <p className="text-xs text-neutral-500">
                    {formatModelSize(model)}
                    {model.archived && ' · archived'}
                  </p>
                  <p
                    className="truncate text-xs text-neutral-400"
                    title={`${model.source} · ${model.license}`}
                  >
                    {model.source} · {model.license}
                  </p>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { MODEL_CATEGORY_LABELS, type CurrentUser, type LibraryModel } from '@dreamstudio/shared';
import { Armchair, Plus } from 'lucide-react';
import { useFurniture } from '../../api/furniture';
import { Button, EmptyState, Page, PageHeader, Spinner } from '../../components/ui';
import { FurnitureForm } from './FurnitureForm';
import { ModelImportDialog } from './ModelImportDialog';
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
    <Page wide>
      <PageHeader
        icon={Armchair}
        title="Furniture"
        description={`${models?.length ?? 0} 3D models designers place in their rooms — furniture, lamps, plants, decor`}
        actions={
          isAdmin &&
          editing === null && (
            <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
              Add model
            </Button>
          )
        }
      />

      {editing === 'new' && <ModelImportDialog onClose={() => setEditing(null)} />}
      {editing !== null && editing !== 'new' && (
        <FurnitureForm key={editing.id} model={editing} onDone={() => setEditing(null)} />
      )}

      {isPending && <Spinner label="Loading models…" />}
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      {models && models.length === 0 && (
        <EmptyState icon={Armchair} title="The library is empty">
          {isAdmin
            ? 'Add the first 3D model — from 3D Warehouse or a file.'
            : 'An admin can add models.'}
        </EmptyState>
      )}

      {[...byCategory.entries()].map(([label, items]) => (
        <section key={label}>
          <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            {label}
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((model) => (
              <button
                key={model.id}
                type="button"
                disabled={!isAdmin}
                onClick={() => setEditing(model)}
                className={`group rounded-xl border border-neutral-200 bg-white p-2 text-left shadow-card transition ${
                  isAdmin
                    ? 'hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-pop'
                    : 'cursor-default'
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
    </Page>
  );
}

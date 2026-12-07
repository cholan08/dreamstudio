import { useState } from 'react';
import { Armchair, Library, PackagePlus, Search, Trash2 } from 'lucide-react';
import {
  MAX_PLACED_OBJECTS,
  MODEL_CATEGORY_LABELS,
  modelCategorySchema,
  type ModelCategory,
} from '@dreamstudio/shared';
import { useCurrentUser } from '../../../components/AppLayout';
import { cx } from '../../../components/ui';
import { ModelImportDialog } from '../../furniture/ModelImportDialog';
import { formatModelSize, ModelThumbnail } from '../../furniture/ModelThumbnail';
import { setDragPayload } from '../dragPayload';
import { isItem, useEditorStore } from '../editorStore';
import { LibraryCard, Section } from './controls';

/** Furniture tool: the model library (drag into the room, or click then click), and what is placed. */
export function FurnitureDrawer() {
  const me = useCurrentUser();
  const library = useEditorStore((state) => state.furnitureLibrary);
  const furniture = useEditorStore((state) => state.furniture);
  const selectedItem = useEditorStore((state) => state.selectedItem);
  const placing = useEditorStore((state) => state.placing);
  const startPlacing = useEditorStore((state) => state.startPlacing);
  const selectItem = useEditorStore((state) => state.selectItem);
  const removeItem = useEditorStore((state) => state.removeItem);
  const [category, setCategory] = useState<ModelCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [importing, setImporting] = useState(false);

  const full = furniture.length >= MAX_PLACED_OBJECTS;
  const available = Object.values(library).filter((model) => !model.archived);
  const usedCategories = modelCategorySchema.options.filter((option) =>
    available.some((model) => model.category === option),
  );
  const query = search.trim().toLowerCase();
  const shown = available
    .filter((model) => category === 'ALL' || model.category === category)
    .filter((model) => !query || model.name.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name));
  const placingId = placing?.kind === 'object' ? placing.modelId : null;

  return (
    <>
      <p className="rounded-lg bg-neutral-100 px-3 py-2 text-xs text-neutral-600">
        {full
          ? `This room has the maximum of ${MAX_PLACED_OBJECTS} pieces.`
          : placingId
            ? `Click a floor, counter or table to place ${library[placingId]?.name ?? 'it'} · Esc cancels.`
            : 'Drag a model into the room — or click it, then click where it goes.'}
      </p>

      <Section
        title="Library"
        icon={Library}
        action={
          me.role === 'admin' && (
            <button
              type="button"
              onClick={() => setImporting(true)}
              title="Add a model from 3D Warehouse or a file"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-accent hover:bg-accent-soft"
            >
              <PackagePlus size={13} /> Add model
            </button>
          )
        }
      >
        <label className="flex h-8 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-2.5 shadow-sm focus-within:border-accent focus-within:ring-3 focus-within:ring-accent-soft">
          <Search size={14} className="text-neutral-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search models"
            className="min-w-0 flex-1 bg-transparent text-xs outline-none"
          />
        </label>
        {usedCategories.length > 1 && (
          <div className="flex flex-wrap gap-1">
            {(['ALL', ...usedCategories] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setCategory(option)}
                className={cx(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition',
                  category === option
                    ? 'bg-accent text-accent-fg'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200',
                )}
              >
                {option === 'ALL' ? 'All' : MODEL_CATEGORY_LABELS[option]}
              </button>
            ))}
          </div>
        )}
        {available.length === 0 ? (
          <p className="text-xs text-neutral-500">
            The furniture library is empty.{' '}
            {me.role === 'admin' ? 'Add a model above.' : 'An admin can add models.'}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {shown.map((model) => (
              <LibraryCard
                key={model.id}
                title={model.name}
                subtitle={formatModelSize(model)}
                active={placingId === model.id}
                disabled={full}
                onClick={() =>
                  startPlacing(
                    placingId === model.id ? null : { kind: 'object', modelId: model.id },
                  )
                }
                onDragStart={(event) => setDragPayload(event, { kind: 'model', id: model.id })}
              >
                <ModelThumbnail model={model} size="h-24 w-full" />
              </LibraryCard>
            ))}
            {shown.length === 0 && (
              <p className="col-span-2 text-xs text-neutral-500">No models match.</p>
            )}
          </div>
        )}
      </Section>

      {furniture.length > 0 && (
        <Section title={`In this room (${furniture.length})`} icon={Armchair}>
          <ul className="space-y-0.5">
            {furniture.map((object) => {
              const active = isItem(selectedItem, 'object', object.id);
              return (
                <li key={object.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => selectItem({ kind: 'object', id: object.id })}
                    className={cx(
                      'min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-xs transition',
                      active
                        ? 'bg-accent-soft text-neutral-900'
                        : 'text-neutral-700 hover:bg-neutral-100',
                    )}
                  >
                    {library[object.modelId]?.name ?? 'Model not in the library'}
                  </button>
                  <button
                    type="button"
                    title="Remove from the room"
                    onClick={() => removeItem({ kind: 'object', id: object.id })}
                    className="rounded-md p-1 text-neutral-400 opacity-0 transition group-hover:opacity-100 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={13} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {importing && (
        <ModelImportDialog
          onClose={() => setImporting(false)}
          onAdded={(model) => startPlacing({ kind: 'object', modelId: model.id })}
        />
      )}
    </>
  );
}

import { useState, type ReactNode } from 'react';
import {
  MAX_PLACED_OBJECTS,
  MODEL_CATEGORY_LABELS,
  modelCategorySchema,
  type ModelCategory,
  type PlacedObject,
} from '@dreamstudio/shared';
import { formatModelSize, ModelThumbnail } from '../furniture/ModelThumbnail';
import { useEditorStore } from './editorStore';
import { normalizeDeg } from './furniture';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium text-neutral-500">{title}</h3>
      {children}
    </section>
  );
}

const button =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50';

/** Right panel: pick models from the library to place, and adjust the selected one. */
export function FurniturePanel() {
  const library = useEditorStore((state) => state.furnitureLibrary);
  const furniture = useEditorStore((state) => state.furniture);
  const selectedObjectId = useEditorStore((state) => state.selectedObjectId);
  const placingModelId = useEditorStore((state) => state.placingModelId);
  const startPlacing = useEditorStore((state) => state.startPlacing);
  const selectObject = useEditorStore((state) => state.selectObject);
  const setPanel = useEditorStore((state) => state.setPanel);
  const [category, setCategory] = useState<ModelCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  const selectedObject = furniture.find((object) => object.id === selectedObjectId);
  const placing = placingModelId ? library[placingModelId] : undefined;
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

  return (
    <aside className="flex w-80 shrink-0 flex-col gap-6 overflow-y-auto border-l border-neutral-200 bg-white p-5">
      <div className="flex items-start justify-between">
        <h2 className="text-sm font-semibold text-neutral-900">Furniture</h2>
        <button
          type="button"
          onClick={() => {
            startPlacing(null);
            setPanel('parts');
          }}
          title="Close"
          className="rounded px-1.5 text-lg leading-none text-neutral-400 hover:text-neutral-900"
        >
          ×
        </button>
      </div>

      {selectedObject && <SelectedObject object={selectedObject} />}

      <Section title="Add to the room">
        {placing ? (
          <div className="space-y-2 rounded-md bg-blue-50 p-2 text-xs text-blue-900">
            <p>
              Click a floor, counter or table to place <strong>{placing.name}</strong>.
            </p>
            <button type="button" onClick={() => startPlacing(null)} className="underline">
              Cancel (Esc)
            </button>
          </div>
        ) : (
          <p className="text-xs text-neutral-500">
            {full
              ? `This room has the maximum of ${MAX_PLACED_OBJECTS} objects.`
              : 'Pick a model, then click where it should go.'}
          </p>
        )}
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search models"
          className="h-8 w-full rounded-lg border border-neutral-300 bg-white px-2.5 text-xs shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
        />
        <div className="flex flex-wrap gap-1">
          {(['ALL', ...usedCategories] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setCategory(option)}
              className={`rounded-full px-2 py-0.5 text-xs ${
                category === option
                  ? 'bg-accent text-accent-fg'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              {option === 'ALL' ? 'All' : MODEL_CATEGORY_LABELS[option]}
            </button>
          ))}
        </div>
        {available.length === 0 ? (
          <p className="text-xs text-neutral-500">
            The furniture library is empty. An admin can add models on the Furniture page.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {shown.map((model) => (
              <button
                key={model.id}
                type="button"
                disabled={full}
                title={`${model.name} · ${formatModelSize(model)}`}
                onClick={() => startPlacing(placingModelId === model.id ? null : model.id)}
                className={`rounded-md border p-1 text-left disabled:opacity-40 ${
                  placingModelId === model.id
                    ? 'border-blue-500 ring-1 ring-blue-500'
                    : 'border-neutral-200 hover:border-neutral-400'
                }`}
              >
                <ModelThumbnail model={model} size="h-20 w-full" />
                <p className="mt-1 truncate text-xs text-neutral-800">{model.name}</p>
              </button>
            ))}
            {shown.length === 0 && (
              <p className="col-span-2 text-xs text-neutral-500">No models match.</p>
            )}
          </div>
        )}
      </Section>

      {furniture.length > 0 && (
        <Section title={`In this room (${furniture.length})`}>
          <ul className="space-y-0.5">
            {furniture.map((object) => (
              <li key={object.id}>
                <button
                  type="button"
                  onClick={() => selectObject(object.id)}
                  className={`w-full truncate rounded px-2 py-1 text-left text-xs ${
                    object.id === selectedObjectId
                      ? 'bg-blue-50 text-blue-900'
                      : 'text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {library[object.modelId]?.name ?? 'Model not in the library'}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </aside>
  );
}

/** Settings of the selected piece: move / turn, height, copy, remove. */
function SelectedObject({ object }: { object: PlacedObject }) {
  const model = useEditorStore((state) => state.furnitureLibrary[object.modelId]);
  const floorY = useEditorStore((state) => state.model?.floorY ?? 0);
  const mode = useEditorStore((state) => state.mode);
  const transformMode = useEditorStore((state) => state.transformMode);
  const setTransformMode = useEditorStore((state) => state.setTransformMode);
  const updateObject = useEditorStore((state) => state.updateObject);
  const duplicateObject = useEditorStore((state) => state.duplicateObject);
  const removeObject = useEditorStore((state) => state.removeObject);

  const [x, y, z] = object.position;
  const heightMm = Math.round((y - floorY) * 1000);
  const turn = (deltaDeg: number) =>
    updateObject(object.id, { rotationYDeg: normalizeDeg(object.rotationYDeg + deltaDeg) });

  return (
    <Section title="Selected">
      <div className="flex gap-2">
        {model && <ModelThumbnail model={model} size="h-14 w-14 shrink-0" />}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-neutral-900">
            {model?.name ?? 'Model not in the library'}
          </p>
          {model && <p className="text-xs text-neutral-500">{formatModelSize(model)}</p>}
        </div>
      </div>

      {mode === 'orbit' ? (
        <div className="grid grid-cols-2 gap-1 rounded-md bg-neutral-100 p-0.5">
          {(['move', 'rotate'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setTransformMode(option)}
              className={`rounded px-2 py-1 text-xs ${
                transformMode === option ? 'bg-white shadow-sm' : 'text-neutral-600'
              }`}
            >
              {option === 'move' ? 'Move' : 'Turn'}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-neutral-500">Switch to Orbit to drag it with the handle.</p>
      )}

      <div className="flex items-center gap-1">
        <button type="button" className={button} onClick={() => turn(-90)} title="Turn left">
          ⟲ 90°
        </button>
        <button type="button" className={button} onClick={() => turn(90)} title="Turn right">
          ⟳ 90°
        </button>
        <label className="ml-auto flex items-center gap-1 text-xs text-neutral-600">
          <input
            type="number"
            step={15}
            value={Math.round(object.rotationYDeg)}
            onChange={(event) =>
              updateObject(
                object.id,
                { rotationYDeg: normalizeDeg(Number(event.target.value) || 0) },
                `turn-${object.id}`,
              )
            }
            className="h-7 w-16 rounded-md border border-neutral-300 bg-white px-1.5 text-xs focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
          />
          °
        </label>
      </div>

      <label className="flex items-center justify-between gap-2 text-xs text-neutral-700">
        Height above floor
        <span className="flex items-center gap-1 text-neutral-600">
          <input
            type="number"
            step={10}
            value={heightMm}
            onChange={(event) =>
              updateObject(
                object.id,
                { position: [x, floorY + (Number(event.target.value) || 0) / 1000, z] },
                `height-${object.id}`,
              )
            }
            className="h-7 w-20 rounded-md border border-neutral-300 bg-white px-1.5 text-xs focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
          />
          mm
        </span>
      </label>

      <div className="flex gap-1">
        <button
          type="button"
          className={button}
          onClick={() => duplicateObject(object.id)}
          title="Ctrl+D"
        >
          Duplicate
        </button>
        <button
          type="button"
          className={`${button} text-red-700`}
          onClick={() => removeObject(object.id)}
          title="Delete"
        >
          Remove
        </button>
      </div>
    </Section>
  );
}

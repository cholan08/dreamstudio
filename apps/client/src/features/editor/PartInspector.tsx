import { useState } from 'react';
import {
  extractDecorCodes,
  normalizeSourceName,
  type ColorFinish,
  type LibraryMaterial,
  type MaterialAssignment,
} from '@dreamstudio/shared';
import { materialMapUrl, useDeleteAlias, useSaveAlias } from '../../api/materials';
import { categoryLabel, type CategoryVisibility } from '../viewer/categories';
import {
  aliasFor,
  effectiveMaterialKey,
  useEditorStore,
  type AliasMap,
  type ModelInfo,
  type PartInfo,
} from './editorStore';
import { LibraryPicker } from './LibraryPicker';
import { COLOR_PRESETS, FINISHES, colorName, finishLabel } from './materials';
import { Swatch } from './Swatch';

interface MaterialDescription {
  name: string;
  color: string;
  image: string | null;
  /** True when shown because of a remembered choice. */
  remembered: boolean;
}

/** Name + swatch of what a part currently shows. */
function describeMaterial(
  model: ModelInfo,
  library: Record<string, LibraryMaterial>,
  aliases: AliasMap,
  part: PartInfo,
  assignment: MaterialAssignment | undefined,
): MaterialDescription {
  if (assignment?.type === 'color') {
    return {
      name: `${colorName(assignment.color)} · ${finishLabel(assignment.finish)}`,
      color: assignment.color,
      image: null,
      remembered: false,
    };
  }
  const aliasId = assignment ? undefined : aliasFor(part, aliases);
  const libraryId = assignment?.type === 'library' ? assignment.materialId : aliasId;
  const libraryMaterial = libraryId ? library[libraryId] : undefined;
  if (libraryMaterial) {
    return {
      name: libraryMaterial.name,
      color: libraryMaterial.color,
      image: libraryMaterial.maps.color ? materialMapUrl(libraryMaterial, 'color') : null,
      remembered: Boolean(aliasId),
    };
  }
  const id = assignment?.type === 'source' ? assignment.materialId : part.sourceMaterialId;
  const source = model.sourceMaterials.find((material) => material.id === id);
  return {
    name: source ? source.name : 'Unknown material',
    color: source?.color ?? '#cccccc',
    image: source?.previewUrl ?? null,
    remembered: false,
  };
}

const formatSize = ([x, y, z]: [number, number, number]) => `${x} × ${y} × ${z} mm`;

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-medium text-neutral-500">{children}</h3>;
}

/** Right-hand panel: what is selected and which material it gets. */
export function PartInspector({ visibility }: { visibility: CategoryVisibility }) {
  const selected = useEditorStore((state) => state.selected);
  const model = useEditorStore((state) => state.model);
  const assignments = useEditorStore((state) => state.assignments);
  const library = useEditorStore((state) => state.library);
  const aliases = useEditorStore((state) => state.aliases);
  const aliasRecords = useEditorStore((state) => state.aliasRecords);
  const assign = useEditorStore((state) => state.assign);
  const select = useEditorStore((state) => state.select);
  const clearSelection = useEditorStore((state) => state.clearSelection);
  const saveAlias = useSaveAlias();
  const deleteAlias = useDeleteAlias();
  const [finish, setFinish] = useState<ColorFinish>('satin');
  const [customColor, setCustomColor] = useState('#b8a58c');

  if (!model) return null;
  const parts = selected
    .map((key) => model.parts[key])
    .filter((part): part is PartInfo => Boolean(part));
  const first = parts[0];
  if (!first) return null;

  const keys = parts.map((part) => part.key);
  const keyOf = (part: PartInfo) =>
    effectiveMaterialKey(assignments[part.key], part.sourceMaterialId, aliasFor(part, aliases));
  const materialKeys = new Set(parts.map(keyOf));
  const currentKey = materialKeys.size === 1 ? [...materialKeys][0] : null;
  const current = currentKey
    ? describeMaterial(model, library, aliases, first, assignments[first.key])
    : null;
  const hasChanges = parts.some((part) => assignments[part.key]);
  const anyRemembered = parts.some((part) => aliasFor(part, aliases));

  // Visible parts that show the same material as the selected part.
  const sameMaterial =
    parts.length === 1 && currentKey
      ? Object.values(model.parts).filter(
          (part) =>
            (visibility[part.category] ?? !part.hiddenByDefault) && keyOf(part) === currentKey,
        )
      : [];

  // Remembering works when all selected parts come from one Cabinet Vision material.
  const sourceNames = new Set(parts.map((part) => part.sourceMaterialName));
  const sourceName = sourceNames.size === 1 ? first.sourceMaterialName : null;
  const aliasRecord = sourceName ? aliasRecords[normalizeSourceName(sourceName)] : undefined;
  const chosenLibraryId =
    currentKey?.startsWith('library:') && !aliasRecord ? currentKey.slice('library:'.length) : null;
  const chosenLibrary = chosenLibraryId ? library[chosenLibraryId] : undefined;

  const applyColor = (color: string) => assign(keys, { type: 'color', color, finish });

  return (
    <aside className="flex w-80 shrink-0 flex-col gap-6 overflow-y-auto border-l border-neutral-200 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {parts.length === 1 ? (
            <>
              <h2 className="text-sm font-semibold text-neutral-900">
                {categoryLabel(first.category)}{' '}
                {categoryLabel(first.category) !== first.category && (
                  <span className="font-normal text-neutral-400">{first.category}</span>
                )}
              </h2>
              <p className="text-xs text-neutral-500">{formatSize(first.sizeMm)}</p>
            </>
          ) : (
            <h2 className="text-sm font-semibold text-neutral-900">
              {parts.length} parts selected
            </h2>
          )}
        </div>
        <button
          type="button"
          onClick={clearSelection}
          title="Clear selection (Esc)"
          className="rounded px-1.5 text-lg leading-none text-neutral-400 hover:text-neutral-900"
        >
          ×
        </button>
      </div>

      <section>
        <SectionTitle>Current material</SectionTitle>
        {current ? (
          <div className="mt-2 flex items-center gap-2">
            <Swatch color={current.color} image={current.image} />
            <div className="min-w-0">
              <p className="truncate text-sm text-neutral-900">{current.name}</p>
              {current.remembered && (
                <p className="text-xs text-neutral-500">
                  {aliasRecord || !sourceName
                    ? 'Remembered choice'
                    : `Matched by decor code ${extractDecorCodes(sourceName)[0] ?? ''}`}
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-neutral-600">Different materials</p>
        )}
        {sourceName && (
          <p className="mt-1 truncate text-xs text-neutral-400" title={sourceName}>
            In Cabinet Vision: {sourceName}
          </p>
        )}
        {sameMaterial.length > 1 && (
          <button
            type="button"
            onClick={() => select(sameMaterial.map((part) => part.key))}
            className="mt-2 block text-xs text-neutral-600 underline hover:text-neutral-900"
          >
            Select all {sameMaterial.length} parts with this material
          </button>
        )}

        {sourceName && chosenLibrary && (
          <button
            type="button"
            disabled={saveAlias.isPending}
            onClick={() => saveAlias.mutate({ sourceName, materialId: chosenLibrary.id })}
            className="mt-3 w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-left text-xs text-neutral-700 hover:bg-neutral-50"
          >
            Always use “{chosenLibrary.name}” for “{sourceName}” — in every project
          </button>
        )}
        {sourceName && aliasRecord && (
          <p className="mt-3 rounded-md bg-neutral-50 px-2.5 py-1.5 text-xs text-neutral-600">
            Remembered: “{sourceName}” → “{library[aliasRecord.materialId]?.name ?? 'material'}”.{' '}
            <button
              type="button"
              disabled={deleteAlias.isPending}
              onClick={() => deleteAlias.mutate(aliasRecord.id)}
              className="underline hover:text-neutral-900"
            >
              Forget
            </button>
          </p>
        )}
        {(saveAlias.error || deleteAlias.error) && (
          <p className="mt-1 text-xs text-red-600">
            {(saveAlias.error ?? deleteAlias.error)?.message}
          </p>
        )}
      </section>

      <section>
        <SectionTitle>Library</SectionTitle>
        <LibraryPicker
          materials={Object.values(library)}
          currentKey={currentKey}
          onPick={(material) => assign(keys, { type: 'library', materialId: material.id })}
        />
      </section>

      <section>
        <SectionTitle>From this design</SectionTitle>
        <div className="mt-2 grid grid-cols-5 gap-2">
          {model.sourceMaterials.map((material) => (
            <button
              key={material.id}
              type="button"
              title={material.name}
              onClick={() => assign(keys, { type: 'source', materialId: material.id })}
              className={`rounded-md p-0.5 ${
                currentKey === `source:${material.id}`
                  ? 'ring-2 ring-neutral-900'
                  : 'hover:ring-2 hover:ring-neutral-300'
              }`}
            >
              <Swatch color={material.color} image={material.previewUrl} size="h-9 w-full" />
            </button>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle>Colours</SectionTitle>
        <div className="mt-2 flex gap-1 rounded-md bg-neutral-100 p-0.5">
          {FINISHES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFinish(item.id)}
              className={`flex-1 rounded px-2 py-1 text-xs ${
                finish === item.id ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-6 gap-2">
          {COLOR_PRESETS.map((preset) => (
            <button
              key={preset.color}
              type="button"
              title={preset.name}
              onClick={() => applyColor(preset.color)}
              className={`rounded-md p-0.5 ${
                currentKey === `color:${preset.color.toLowerCase()}:${finish}`
                  ? 'ring-2 ring-neutral-900'
                  : 'hover:ring-2 hover:ring-neutral-300'
              }`}
            >
              <Swatch color={preset.color} size="h-7 w-full" />
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <input
            type="color"
            value={customColor}
            onChange={(event) => setCustomColor(event.target.value)}
            className="h-8 w-10 cursor-pointer rounded border border-neutral-300"
            title="Pick any colour"
          />
          <button
            type="button"
            onClick={() => applyColor(customColor)}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Use this colour
          </button>
        </div>
      </section>

      {hasChanges && (
        <button
          type="button"
          onClick={() => assign(keys, null)}
          className="self-start text-xs text-neutral-600 underline hover:text-neutral-900"
        >
          {anyRemembered ? 'Back to the remembered material' : 'Reset to the original material'}
        </button>
      )}
    </aside>
  );
}

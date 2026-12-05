import { Boxes, DoorOpen, Palette, Ruler } from 'lucide-react';
import {
  extractDecorCodes,
  normalizeSourceName,
  type LibraryMaterial,
  type MaterialAssignment,
} from '@dreamstudio/shared';
import { materialMapUrl, useDeleteAlias, useSaveAlias } from '../../../api/materials';
import { cx } from '../../../components/ui';
import { categoryLabel, type CategoryVisibility } from '../../viewer/categories';
import {
  aliasFor,
  effectiveMaterialKey,
  useEditorStore,
  type AliasMap,
  type ModelInfo,
  type PartInfo,
} from '../editorStore';
import { colorName, finishLabel } from '../materials';
import { doorsOf, isPartVisible, selectionKinds } from '../selectionGroups';
import { Swatch } from '../Swatch';
import { unitTypeLabel } from '../units';
import { Section } from './controls';
import { InspectorFrame } from './InspectorFrame';

interface MaterialDescription {
  name: string;
  color: string;
  image: string | null;
  /** True when shown because of a remembered choice (or decor-code match). */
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

const CHIP =
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition';

/** Selected parts: what they are, their material, and quick ways to narrow or widen the selection. */
export function PartsInspector({ visibility }: { visibility: CategoryVisibility }) {
  const selected = useEditorStore((state) => state.selected);
  const model = useEditorStore((state) => state.model);
  const assignments = useEditorStore((state) => state.assignments);
  const library = useEditorStore((state) => state.library);
  const aliases = useEditorStore((state) => state.aliases);
  const aliasRecords = useEditorStore((state) => state.aliasRecords);
  const openDoors = useEditorStore((state) => state.openDoors);
  const assign = useEditorStore((state) => state.assign);
  const select = useEditorStore((state) => state.select);
  const openTool = useEditorStore((state) => state.openTool);
  const tool = useEditorStore((state) => state.tool);
  const drawerOpen = useEditorStore((state) => state.drawerOpen);
  const setDoorsOpen = useEditorStore((state) => state.setDoorsOpen);
  const saveAlias = useSaveAlias();
  const deleteAlias = useDeleteAlias();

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

  // What the selection is: one part, whole units, or a mix.
  const units = new Set(parts.map((part) => part.unitId).filter(Boolean) as string[]);
  const oneUnit = units.size === 1 ? model.units?.[[...units][0]!] : undefined;
  const title =
    parts.length === 1
      ? categoryLabel(first.category) === first.category && first.type
        ? `${first.type} · ${first.category}`
        : categoryLabel(first.category)
      : oneUnit
        ? unitTypeLabel(oneUnit.type)
        : units.size > 1
          ? `${units.size} units`
          : `${parts.length} parts`;
  const subtitle = parts.length === 1 ? formatSize(first.sizeMm) : `${parts.length} parts selected`;

  const kinds = selectionKinds(model, keys);
  const showKinds =
    [kinds.doors, kinds.body, kinds.hardware].filter((list) => list.length > 0).length > 1;

  // Visible parts that show the same material as the selected part.
  const sameMaterial =
    parts.length === 1 && currentKey
      ? Object.values(model.parts).filter(
          (part) => isPartVisible(part, visibility) && keyOf(part) === currentKey,
        )
      : [];

  // Remembering works when all selected parts come from one Cabinet Vision material.
  const sourceNames = new Set(parts.map((part) => part.sourceMaterialName));
  const sourceName = sourceNames.size === 1 ? first.sourceMaterialName : null;
  const aliasRecord = sourceName ? aliasRecords[normalizeSourceName(sourceName)] : undefined;
  const chosenLibraryId =
    currentKey?.startsWith('library:') && !aliasRecord ? currentKey.slice('library:'.length) : null;
  const chosenLibrary = chosenLibraryId ? library[chosenLibraryId] : undefined;

  const doors = doorsOf(model, keys);
  const doorsOpen = doors.length > 0 && doors.every((id) => openDoors[id]);
  const wholeUnitKeys = (() => {
    if (parts.length !== 1 || !first.unitId) return null;
    const unit = model.units?.[first.unitId];
    return unit
      ? unit.partKeys.filter((key) => {
          const part = model.parts[key];
          return part && isPartVisible(part, visibility);
        })
      : null;
  })();

  return (
    <InspectorFrame
      title={title}
      subtitle={subtitle}
      actions={
        <>
          <button
            type="button"
            onClick={() => openTool('materials')}
            className={cx(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold shadow-sm transition',
              tool === 'materials' && drawerOpen
                ? 'border border-accent bg-accent-soft text-accent'
                : 'bg-accent text-accent-fg hover:brightness-110',
            )}
          >
            <Palette size={14} /> Change material
          </button>
          {doors.length > 0 && (
            <button
              type="button"
              onClick={() => setDoorsOpen(doors, !doorsOpen)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50"
            >
              <DoorOpen size={14} /> {doorsOpen ? 'Close' : 'Open'}{' '}
              {doors.length > 1 ? `${doors.length} doors` : 'door'}
            </button>
          )}
        </>
      }
    >
      {(wholeUnitKeys || showKinds) && (
        <Section title="Selection" icon={Boxes}>
          <div className="flex flex-wrap gap-1.5">
            {wholeUnitKeys && wholeUnitKeys.length > 1 && (
              <button
                type="button"
                onClick={() => select(wholeUnitKeys)}
                className={cx(CHIP, 'border-accent text-accent hover:bg-accent-soft')}
                title="Same as Ctrl+click"
              >
                Whole {unitTypeLabel(model.units?.[first.unitId!]?.type).toLowerCase()}
              </button>
            )}
            {showKinds &&
              (
                [
                  ['Doors', kinds.doors],
                  ['Body', kinds.body],
                  ['Handles', kinds.hardware],
                ] as const
              )
                .filter(([, list]) => list.length > 0)
                .map(([label, list]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => select(list)}
                    title={`Keep only the ${label.toLowerCase()} selected`}
                    className={cx(
                      CHIP,
                      'border-neutral-300 text-neutral-700 hover:border-neutral-500',
                    )}
                  >
                    Only {label.toLowerCase()}{' '}
                    <span className="text-neutral-400">{list.length}</span>
                  </button>
                ))}
          </div>
        </Section>
      )}

      <Section title="Material" icon={Palette}>
        {current ? (
          <div className="flex items-center gap-2.5">
            <Swatch color={current.color} image={current.image} size="h-11 w-11" />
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
          <p className="text-sm text-neutral-600">Different materials</p>
        )}
        {sourceName && (
          <p className="truncate text-xs text-neutral-400" title={sourceName}>
            In Cabinet Vision: {sourceName}
          </p>
        )}
        {sameMaterial.length > 1 && (
          <button
            type="button"
            onClick={() => select(sameMaterial.map((part) => part.key))}
            className="block text-xs text-neutral-600 underline hover:text-neutral-900"
          >
            Select all {sameMaterial.length} parts with this material
          </button>
        )}
        {sourceName && chosenLibrary && (
          <button
            type="button"
            disabled={saveAlias.isPending}
            onClick={() => saveAlias.mutate({ sourceName, materialId: chosenLibrary.id })}
            className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-left text-xs text-neutral-700 hover:bg-neutral-50"
          >
            Always use “{chosenLibrary.name}” for “{sourceName}” — in every project
          </button>
        )}
        {sourceName && aliasRecord && (
          <p className="rounded-lg bg-neutral-100 px-2.5 py-1.5 text-xs text-neutral-600">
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
          <p className="text-xs text-red-600">{(saveAlias.error ?? deleteAlias.error)?.message}</p>
        )}
        {hasChanges && (
          <button
            type="button"
            onClick={() => assign(keys, null)}
            className="text-xs text-neutral-600 underline hover:text-neutral-900"
          >
            {anyRemembered ? 'Back to the remembered material' : 'Back to the original material'}
          </button>
        )}
      </Section>

      {parts.length === 1 && (
        <Section title="Part" icon={Ruler}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-neutral-500">Size</dt>
            <dd className="text-neutral-900">{formatSize(first.sizeMm)}</dd>
            <dt className="text-neutral-500">Code</dt>
            <dd className="text-neutral-900">{first.category}</dd>
            {first.unitId && model.units?.[first.unitId] && (
              <>
                <dt className="text-neutral-500">Belongs to</dt>
                <dd className="text-neutral-900">
                  {unitTypeLabel(model.units[first.unitId]!.type)}
                </dd>
              </>
            )}
          </dl>
        </Section>
      )}
    </InspectorFrame>
  );
}

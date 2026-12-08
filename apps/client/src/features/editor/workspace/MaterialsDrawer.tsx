import { useState } from 'react';
import { Link } from 'react-router';
import { Library, Paintbrush, Search, Shapes, Sparkles } from 'lucide-react';
import {
  MATERIAL_CATEGORY_LABELS,
  type ColorFinish,
  type MaterialAssignment,
  type MaterialCategory,
} from '@dreamstudio/shared';
import { useAiStatus } from '../../../api/ai';
import { materialMapUrl } from '../../../api/materials';
import { cx } from '../../../components/ui';
import { AiMaterialMatchDialog } from '../../ai/AiMaterialMatchDialog';
import { aiAvailability } from '../../ai/availability';
import { setDragPayload } from '../dragPayload';
import { aliasFor, effectiveMaterialKey, useEditorStore } from '../editorStore';
import { COLOR_PRESETS, FINISHES } from '../materials';
import { Swatch } from '../Swatch';
import { LibraryCard, Section, Segmented } from './controls';

/** Materials tool: the company library, the design's own materials, and plain colours. */
export function MaterialsDrawer() {
  const library = useEditorStore((state) => state.library);
  const model = useEditorStore((state) => state.model);
  const selected = useEditorStore((state) => state.selected);
  const assignments = useEditorStore((state) => state.assignments);
  const aliases = useEditorStore((state) => state.aliases);
  const assign = useEditorStore((state) => state.assign);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<MaterialCategory | 'ALL'>('ALL');
  const [finish, setFinish] = useState<ColorFinish>('satin');
  const [customColor, setCustomColor] = useState('#b8a58c');
  const [matching, setMatching] = useState(false);
  const { data: aiStatus } = useAiStatus();
  const ai = aiAvailability(aiStatus, 'claude');

  // The material all selected parts share (to mark it), if they share one.
  const keys = selected.filter((key) => model?.parts[key]);
  const materialKeys = new Set(
    keys.map((key) => {
      const part = model!.parts[key]!;
      return effectiveMaterialKey(assignments[key], part.sourceMaterialId, aliasFor(part, aliases));
    }),
  );
  const currentKey = materialKeys.size === 1 ? [...materialKeys][0] : null;
  const apply = (assignment: MaterialAssignment) => {
    if (keys.length > 0) assign(keys, assignment);
  };

  const active = Object.values(library).filter((material) => !material.archived);
  const categories = [...new Set(active.map((material) => material.category))];
  const search = query.trim().toLowerCase();
  const shown = active
    .filter(
      (material) =>
        (category === 'ALL' || material.category === category) &&
        (!search ||
          material.name.toLowerCase().includes(search) ||
          (material.code ?? '').toLowerCase().includes(search) ||
          (material.brand ?? '').toLowerCase().includes(search)),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <p
        className={cx(
          'rounded-lg px-3 py-2 text-xs',
          keys.length > 0 ? 'bg-accent-soft text-neutral-800' : 'bg-neutral-100 text-neutral-600',
        )}
      >
        {keys.length > 0
          ? `Click a material to give it to the ${keys.length === 1 ? 'selected part' : `${keys.length} selected parts`}.`
          : 'Drag a material onto any part — or select parts first (Ctrl+click = whole cabinet), then click a material.'}
      </p>

      <Section title="Library" icon={Library}>
        {active.length === 0 ? (
          <p className="text-xs text-neutral-500">
            No materials yet.{' '}
            <Link to="/materials" className="underline">
              Add materials
            </Link>{' '}
            (admins).
          </p>
        ) : (
          <>
            <label className="flex h-8 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-2.5 shadow-sm focus-within:border-accent focus-within:ring-3 focus-within:ring-accent-soft">
              <Search size={14} className="text-neutral-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, decor code, brand"
                className="min-w-0 flex-1 bg-transparent text-xs outline-none"
              />
            </label>
            {categories.length > 1 && (
              <div className="flex flex-wrap gap-1">
                {(['ALL', ...categories] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(item)}
                    className={cx(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition',
                      category === item
                        ? 'bg-accent text-accent-fg'
                        : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200',
                    )}
                  >
                    {item === 'ALL' ? 'All' : MATERIAL_CATEGORY_LABELS[item]}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              {shown.map((material) => (
                <LibraryCard
                  key={material.id}
                  title={material.name}
                  subtitle={material.code ?? undefined}
                  active={currentKey === `library:${material.id}`}
                  onClick={() => apply({ type: 'library', materialId: material.id })}
                  onDragStart={(event) =>
                    setDragPayload(event, { kind: 'material', id: material.id })
                  }
                >
                  <Swatch
                    color={material.color}
                    image={material.maps.color ? materialMapUrl(material, 'color') : null}
                    size="h-16 w-full"
                  />
                </LibraryCard>
              ))}
              {shown.length === 0 && (
                <p className="col-span-3 text-xs text-neutral-500">No material matches.</p>
              )}
            </div>
          </>
        )}
      </Section>

      {model && model.sourceMaterials.length > 0 && (
        <Section
          title="From this design"
          icon={Shapes}
          action={
            ai.visible && (
              <button
                type="button"
                onClick={() => setMatching(true)}
                title={
                  ai.disabledReason ??
                  'Let AI suggest a library material for each material of this design'
                }
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-accent transition hover:bg-accent-soft"
              >
                <Sparkles size={12} /> Match with AI
              </button>
            )
          }
        >
          {matching && <AiMaterialMatchDialog onClose={() => setMatching(false)} />}
          <div className="grid grid-cols-5 gap-1.5">
            {model.sourceMaterials.map((material) => (
              <button
                key={material.id}
                type="button"
                title={material.name}
                draggable
                onDragStart={(event) => setDragPayload(event, { kind: 'source', id: material.id })}
                onClick={() => apply({ type: 'source', materialId: material.id })}
                className={cx(
                  'rounded-lg p-0.5 transition',
                  currentKey === `source:${material.id}`
                    ? 'ring-2 ring-accent'
                    : 'hover:ring-2 hover:ring-neutral-300',
                )}
              >
                <Swatch color={material.color} image={material.previewUrl} size="h-10 w-full" />
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Colours" icon={Paintbrush}>
        <Segmented
          value={finish}
          options={FINISHES.map((item) => ({ id: item.id, label: item.label }))}
          onChange={setFinish}
        />
        <div className="grid grid-cols-6 gap-1.5">
          {COLOR_PRESETS.map((preset) => (
            <button
              key={preset.color}
              type="button"
              title={preset.name}
              draggable
              onDragStart={(event) =>
                setDragPayload(event, { kind: 'color', color: preset.color, finish })
              }
              onClick={() => apply({ type: 'color', color: preset.color, finish })}
              className={cx(
                'rounded-lg p-0.5 transition',
                currentKey === `color:${preset.color.toLowerCase()}:${finish}`
                  ? 'ring-2 ring-accent'
                  : 'hover:ring-2 hover:ring-neutral-300',
              )}
            >
              <Swatch color={preset.color} size="h-8 w-full" />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={customColor}
            onChange={(event) => setCustomColor(event.target.value)}
            className="h-8 w-10 cursor-pointer rounded border border-neutral-300"
            title="Pick any colour"
          />
          <button
            type="button"
            disabled={keys.length === 0}
            onClick={() => apply({ type: 'color', color: customColor, finish })}
            className="inline-flex h-8 items-center rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:opacity-40"
          >
            Use this colour
          </button>
        </div>
      </Section>
    </>
  );
}

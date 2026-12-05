import { useState } from 'react';
import { Search } from 'lucide-react';
import type { ColorFinish, Surface } from '@dreamstudio/shared';
import { materialMapUrl } from '../../../api/materials';
import { cx } from '../../../components/ui';
import { useEditorStore } from '../editorStore';
import { COLOR_PRESETS, FINISHES } from '../materials';
import { Swatch } from '../Swatch';
import { Segmented } from './controls';

const sameSurface = (a: Surface | undefined, b: Surface) =>
  JSON.stringify(a ?? null) === JSON.stringify(b);

/** Choose a colour (with finish) or a library material for a ceiling, frame or furniture part. */
export function SurfacePicker({
  value,
  onChange,
}: {
  value: Surface | undefined;
  onChange: (surface: Surface) => void;
}) {
  const library = useEditorStore((state) => state.library);
  const [finish, setFinish] = useState<ColorFinish>(
    value?.type === 'color' ? value.finish : 'satin',
  );
  const [query, setQuery] = useState('');
  const materials = Object.values(library)
    .filter((material) => !material.archived)
    .filter((material) => {
      const search = query.trim().toLowerCase();
      return (
        !search ||
        material.name.toLowerCase().includes(search) ||
        (material.code ?? '').toLowerCase().includes(search)
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-2.5">
      <Segmented
        value={finish}
        options={FINISHES.map((item) => ({ id: item.id, label: item.label }))}
        onChange={(next) => {
          setFinish(next);
          if (value?.type === 'color') onChange({ ...value, finish: next });
        }}
      />
      <div className="grid grid-cols-6 gap-1.5">
        {COLOR_PRESETS.map((preset) => {
          const surface: Surface = { type: 'color', color: preset.color, finish };
          return (
            <button
              key={preset.color}
              type="button"
              title={preset.name}
              onClick={() => onChange(surface)}
              className={cx(
                'rounded-lg p-0.5 transition',
                sameSurface(value, surface)
                  ? 'ring-2 ring-accent'
                  : 'hover:ring-2 hover:ring-neutral-300',
              )}
            >
              <Swatch color={preset.color} size="h-7 w-full" />
            </button>
          );
        })}
      </div>
      <label className="flex items-center gap-2 text-xs text-neutral-600">
        <input
          type="color"
          value={value?.type === 'color' ? value.color : '#ffffff'}
          onChange={(event) => onChange({ type: 'color', color: event.target.value, finish })}
          className="h-7 w-9 cursor-pointer rounded border border-neutral-300"
        />
        Any colour
      </label>
      {Object.keys(library).length > 0 && (
        <>
          <label className="flex h-7 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-2 shadow-sm">
            <Search size={12} className="text-neutral-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Library materials"
              className="min-w-0 flex-1 bg-transparent text-xs outline-none"
            />
          </label>
          <div className="grid max-h-44 grid-cols-4 gap-1.5 overflow-y-auto pr-0.5">
            {materials.map((material) => {
              const surface: Surface = { type: 'library', materialId: material.id };
              return (
                <button
                  key={material.id}
                  type="button"
                  title={material.name}
                  onClick={() => onChange(surface)}
                  className={cx(
                    'rounded-lg p-0.5 transition',
                    sameSurface(value, surface)
                      ? 'ring-2 ring-accent'
                      : 'hover:ring-2 hover:ring-neutral-300',
                  )}
                >
                  <Swatch
                    color={material.color}
                    image={material.maps.color ? materialMapUrl(material, 'color') : null}
                    size="h-10 w-full"
                  />
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

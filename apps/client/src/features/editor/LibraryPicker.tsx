import { useState } from 'react';
import { Link } from 'react-router';
import {
  MATERIAL_CATEGORY_LABELS,
  type LibraryMaterial,
  type MaterialCategory,
} from '@dreamstudio/shared';
import { materialMapUrl } from '../../api/materials';
import { Swatch } from './Swatch';

interface LibraryPickerProps {
  materials: LibraryMaterial[];
  currentKey: string | null;
  onPick: (material: LibraryMaterial) => void;
}

/** The company's library in the editor: search, filter by category, pick. */
export function LibraryPicker({ materials, currentKey, onPick }: LibraryPickerProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<MaterialCategory | 'ALL'>('ALL');

  const active = materials.filter((material) => !material.archived);
  if (active.length === 0) {
    return (
      <p className="mt-2 text-xs text-neutral-500">
        No materials in the library yet.{' '}
        <Link to="/materials" className="underline">
          Add materials
        </Link>{' '}
        (admins).
      </p>
    );
  }

  const categories = [...new Set(active.map((material) => material.category))];
  const search = query.trim().toLowerCase();
  const shown = active.filter(
    (material) =>
      (category === 'ALL' || material.category === category) &&
      (!search ||
        material.name.toLowerCase().includes(search) ||
        (material.code ?? '').toLowerCase().includes(search) ||
        (material.brand ?? '').toLowerCase().includes(search)),
  );

  return (
    <div className="mt-2 space-y-2">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search materials"
        className="h-8 w-full rounded-lg border border-neutral-300 bg-white px-2.5 text-xs shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
      />
      {categories.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {(['ALL', ...categories] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`rounded-full px-2 py-0.5 text-xs ${
                category === item
                  ? 'bg-accent text-accent-fg'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              {item === 'ALL' ? 'All' : MATERIAL_CATEGORY_LABELS[item]}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {shown.map((material) => (
          <button
            key={material.id}
            type="button"
            title={`${material.name} · ${material.widthMm} × ${material.heightMm} mm`}
            onClick={() => onPick(material)}
            className={`rounded-md p-0.5 text-left ${
              currentKey === `library:${material.id}`
                ? 'ring-2 ring-neutral-900'
                : 'hover:ring-2 hover:ring-neutral-300'
            }`}
          >
            <Swatch
              color={material.color}
              image={material.maps.color ? materialMapUrl(material, 'color') : null}
              size="h-12 w-full"
            />
            <span className="mt-1 block truncate text-[11px] text-neutral-700">
              {material.name}
            </span>
          </button>
        ))}
        {shown.length === 0 && (
          <p className="col-span-3 text-xs text-neutral-500">No material matches.</p>
        )}
      </div>
    </div>
  );
}

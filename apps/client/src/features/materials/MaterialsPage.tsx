import { useState } from 'react';
import {
  MATERIAL_CATEGORY_LABELS,
  type CurrentUser,
  type LibraryMaterial,
} from '@dreamstudio/shared';
import { materialMapUrl, useMaterials } from '../../api/materials';
import { Swatch } from '../editor/Swatch';
import { BulkMaterialImport } from './BulkMaterialImport';
import { MaterialForm } from './MaterialForm';

/** The company's material library. Admins add and edit; everyone can browse. */
export function MaterialsPage({ me }: { me: CurrentUser }) {
  const { data: materials, isPending, error } = useMaterials();
  // null = no form, 'new' = add form, otherwise the material being edited
  const [editing, setEditing] = useState<LibraryMaterial | 'new' | 'bulk' | null>(null);
  const isAdmin = me.role === 'admin';

  const byCategory = new Map<string, LibraryMaterial[]>();
  for (const material of materials ?? []) {
    const label = MATERIAL_CATEGORY_LABELS[material.category];
    byCategory.set(label, [...(byCategory.get(label) ?? []), material]);
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-neutral-900">Materials</h1>
            <p className="text-sm text-neutral-500">
              The library designers pick from in the editor.
            </p>
          </div>
          {isAdmin && editing === null && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditing('bulk')}
                className="rounded-md border border-neutral-300 px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-50"
              >
                Add many from a catalogue
              </button>
              <button
                type="button"
                onClick={() => setEditing('new')}
                className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
              >
                Add material
              </button>
            </div>
          )}
        </div>

        {editing === 'bulk' && (
          <BulkMaterialImport existing={materials ?? []} onDone={() => setEditing(null)} />
        )}
        {editing !== null && editing !== 'bulk' && (
          <MaterialForm
            key={editing === 'new' ? 'new' : editing.id}
            material={editing === 'new' ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        )}

        {isPending && <p className="text-sm text-neutral-500">Loading materials…</p>}
        {error && <p className="text-sm text-red-600">{error.message}</p>}
        {materials && materials.length === 0 && (
          <p className="text-sm text-neutral-500">
            The library is empty.{' '}
            {isAdmin ? 'Add the first material above.' : 'An admin can add materials.'}
          </p>
        )}

        {[...byCategory.entries()].map(([label, items]) => (
          <section key={label}>
            <h2 className="text-sm font-semibold text-neutral-900">{label}</h2>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((material) => (
                <button
                  key={material.id}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => setEditing(material)}
                  className={`rounded-lg border border-neutral-200 bg-white p-2 text-left ${
                    isAdmin ? 'hover:border-neutral-400' : 'cursor-default'
                  } ${material.archived ? 'opacity-50' : ''}`}
                >
                  <Swatch
                    color={material.color}
                    image={material.maps.color ? materialMapUrl(material, 'color') : null}
                    size="h-24 w-full"
                  />
                  <p className="mt-2 truncate text-sm font-medium text-neutral-900">
                    {material.name}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {material.code && (
                      <span className="font-medium text-neutral-700">{material.code} · </span>
                    )}
                    {material.brand && `${material.brand} · `}
                    {material.widthMm} × {material.heightMm} mm
                    {material.archived && ' · archived'}
                  </p>
                  <p
                    className="truncate text-xs text-neutral-400"
                    title={`${material.source} · ${material.license}`}
                  >
                    {material.source} · {material.license}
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

import { useState } from 'react';
import {
  MATERIAL_CATEGORY_LABELS,
  type CurrentUser,
  type LibraryMaterial,
} from '@dreamstudio/shared';
import { Layers, Plus, Upload } from 'lucide-react';
import { materialMapUrl, useMaterials } from '../../api/materials';
import { Button, EmptyState, Page, PageHeader, Spinner } from '../../components/ui';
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
    <Page wide>
      <PageHeader
        icon={Layers}
        title="Materials"
        description={`${materials?.length ?? 0} decors and finishes designers pick from in the editor`}
        actions={
          isAdmin &&
          editing === null && (
            <>
              <Button icon={Upload} onClick={() => setEditing('bulk')}>
                Add many from a catalogue
              </Button>
              <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
                Add material
              </Button>
            </>
          )
        }
      />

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

      {isPending && <Spinner label="Loading materials…" />}
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      {materials && materials.length === 0 && (
        <EmptyState icon={Layers} title="The library is empty">
          {isAdmin
            ? 'Add the first material, or many at once from a catalogue.'
            : 'An admin can add materials.'}
        </EmptyState>
      )}

      {[...byCategory.entries()].map(([label, items]) => (
        <section key={label}>
          <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            {label}
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((material) => (
              <button
                key={material.id}
                type="button"
                disabled={!isAdmin}
                onClick={() => setEditing(material)}
                className={`group rounded-xl border border-neutral-200 bg-white p-2 text-left shadow-card transition ${
                  isAdmin
                    ? 'hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-pop'
                    : 'cursor-default'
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
    </Page>
  );
}

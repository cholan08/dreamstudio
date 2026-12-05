import { useState } from 'react';
import type { ImportSummary } from '@dreamstudio/shared';
import { useCarryOver } from '../../api/scenes';
import { useEditorStore } from '../editor/editorStore';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Re-import sync for the shown version: what was carried over from an earlier version, and a
 * way to copy the work of another version (e.g. for versions imported before sync existed).
 */
export function SyncPanel({
  projectId,
  imports,
  selected,
}: {
  projectId: string;
  imports: ImportSummary[];
  selected: ImportSummary;
}) {
  const carryOver = useCarryOver(projectId);
  const editorReady = useEditorStore((state) => state.importId === selected.id);
  const unsaved = useEditorStore((state) => state.revision !== state.savedRevision);
  const others = imports.filter((item) => item.status === 'READY' && item.id !== selected.id);
  const [fromId, setFromId] = useState('');
  const sync = selected.sync;
  const from = others.find((item) => item.id === fromId) ?? others[0];

  if (!sync && others.length === 0) return null;

  const copy = () => {
    if (!from) return;
    const ok = window.confirm(
      `Replace the work in v${selected.version} (materials, lighting, furniture, ceilings, windows, views) with the work of v${from.version}? This cannot be undone.`,
    );
    if (!ok) return;
    carryOver.mutate(
      { fromImportId: from.id, toImportId: selected.id },
      {
        onSuccess: ({ scene }) => {
          useEditorStore.getState().load(selected.id, scene.data);
        },
      },
    );
  };

  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
        From earlier versions
      </h2>
      {sync && (
        <div className="space-y-1 rounded-md bg-emerald-50 p-2 text-xs text-emerald-900">
          <p className="font-medium">Carried over from v{sync.fromVersion}</p>
          <p>
            {sync.parts.total - sync.parts.added} of {plural(sync.parts.total, 'part')} matched
            {sync.parts.moved > 0 && ` (${sync.parts.moved} moved)`}
            {sync.parts.added > 0 && ` · ${plural(sync.parts.added, 'new part')}`}
            {sync.parts.removed > 0 && ` · ${plural(sync.parts.removed, 'part')} removed`}.
          </p>
          <p>
            {plural(sync.materials.carried, 'material choice')}
            {sync.materials.dropped > 0 && ` (${sync.materials.dropped} left behind)`},{' '}
            {plural(sync.furniture, 'furniture piece')}, {plural(sync.lights, 'light')},{' '}
            {sync.ceilings > 0 && `${plural(sync.ceilings, 'false ceiling')}, `}
            {sync.windows > 0 && `${plural(sync.windows, 'window')}, `}
            {sync.wallPanels > 0 && `${plural(sync.wallPanels, 'wall panel')}, `}
            {plural(sync.views, 'view')}.
          </p>
          {sync.parts.added > 0 && (
            <p className="text-emerald-800">
              New parts show their original material — check them in the 3D view.
            </p>
          )}
        </div>
      )}
      {others.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <select
              value={from?.id ?? ''}
              onChange={(event) => setFromId(event.target.value)}
              className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2 py-1 text-xs"
            >
              {others.map((item) => (
                <option key={item.id} value={item.id}>
                  v{item.version} · {item.fileName}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!from || !editorReady || unsaved || carryOver.isPending}
              onClick={copy}
              title={unsaved ? 'Wait until your changes are saved' : undefined}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {carryOver.isPending ? 'Copying…' : 'Copy work'}
            </button>
          </div>
          <p className="text-xs text-neutral-500">
            Copies materials (matched part by part), lighting, furniture, ceilings, windows and
            views into this version.
          </p>
          {carryOver.isError && <p className="text-xs text-red-600">{carryOver.error.message}</p>}
        </div>
      )}
    </section>
  );
}

import { useState } from 'react';
import { Bookmark, BookmarkPlus, Footprints, Pencil, Rotate3d, Trash2 } from 'lucide-react';
import { MAX_CAMERA_VIEWS, type CameraView } from '@dreamstudio/shared';
import { readCamera } from '../cameraBridge';
import { nextViewName } from '../cameraViews';
import { useEditorStore } from '../editorStore';
import { Section, Tip } from './controls';

/** Views tool: save the current camera as a named view, go back to it, rename, delete. */
export function ViewsDrawer({ onGoToView }: { onGoToView: (view: CameraView) => void }) {
  const views = useEditorStore((state) => state.views);
  const addView = useEditorStore((state) => state.addView);
  const renameView = useEditorStore((state) => state.renameView);
  const removeView = useEditorStore((state) => state.removeView);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const saveCurrent = () => {
    const camera = readCamera();
    if (!camera) return;
    const name = nextViewName(views);
    const id = addView({ ...camera, name });
    if (id) {
      setEditingId(id);
      setDraft(name);
    }
  };
  const finishRename = () => {
    if (editingId) renameView(editingId, draft);
    setEditingId(null);
  };

  return (
    <>
      <button
        type="button"
        disabled={views.length >= MAX_CAMERA_VIEWS}
        onClick={saveCurrent}
        className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <BookmarkPlus size={16} /> Save the current view
      </button>
      <Tip>
        Move the camera to a nice spot and save it. Views are used for photoreal images, videos and
        presenting.
      </Tip>

      <Section title={`Saved views (${views.length})`} icon={Bookmark}>
        {views.length === 0 ? (
          <p className="text-xs text-neutral-500">No saved views yet.</p>
        ) : (
          <ul className="space-y-1">
            {views.map((view) => (
              <li key={view.id} className="group flex items-center gap-1">
                {editingId === view.id ? (
                  <input
                    autoFocus
                    value={draft}
                    maxLength={60}
                    onChange={(event) => setDraft(event.target.value)}
                    onBlur={finishRename}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') finishRename();
                      if (event.key === 'Escape') setEditingId(null);
                    }}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-2 text-xs"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onGoToView(view)}
                    title="Go to this view"
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-neutral-200 px-2 py-1.5 text-left text-xs text-neutral-800 transition hover:border-neutral-400 hover:bg-neutral-50"
                  >
                    {view.mode === 'walk' ? (
                      <Footprints size={13} className="shrink-0 text-neutral-400" />
                    ) : (
                      <Rotate3d size={13} className="shrink-0 text-neutral-400" />
                    )}
                    <span className="truncate">{view.name}</span>
                  </button>
                )}
                <button
                  type="button"
                  title="Rename"
                  onClick={() => {
                    setEditingId(view.id);
                    setDraft(view.name);
                  }}
                  className="rounded-md p-1 text-neutral-400 opacity-0 transition group-hover:opacity-100 hover:bg-neutral-100 hover:text-neutral-900"
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  title="Delete"
                  onClick={() => removeView(view.id)}
                  className="rounded-md p-1 text-neutral-400 opacity-0 transition group-hover:opacity-100 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

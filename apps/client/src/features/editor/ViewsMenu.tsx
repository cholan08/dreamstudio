import { useEffect, useRef, useState } from 'react';
import { MAX_CAMERA_VIEWS, type CameraView } from '@dreamstudio/shared';
import { readCamera } from './cameraBridge';
import { nextViewName } from './cameraViews';
import { useEditorStore } from './editorStore';

/** Toolbar dropdown: save the current camera position as a named view, and go back to it. */
export function ViewsMenu({ onGoToView }: { onGoToView: (view: CameraView) => void }) {
  const views = useEditorStore((state) => state.views);
  const addView = useEditorStore((state) => state.addView);
  const renameView = useEditorStore((state) => state.renameView);
  const removeView = useEditorStore((state) => state.removeView);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const box = useRef<HTMLDivElement>(null);

  // Close when clicking elsewhere.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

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
    <div ref={box} className="relative">
      <button
        type="button"
        title="Save camera positions for images and presentations"
        onClick={() => setOpen((value) => !value)}
        className={`rounded-md px-2.5 py-1 text-xs font-medium ${
          open ? 'bg-neutral-900 text-white' : 'text-neutral-700 hover:bg-neutral-100'
        }`}
      >
        Views{views.length > 0 ? ` (${views.length})` : ''} ▾
      </button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 w-64 space-y-2 rounded-lg border border-neutral-200 bg-white p-2 shadow-lg">
          <button
            type="button"
            disabled={views.length >= MAX_CAMERA_VIEWS}
            onClick={saveCurrent}
            className="w-full rounded-md bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-700 disabled:bg-neutral-400"
          >
            Save current view
          </button>
          {views.length === 0 ? (
            <p className="px-1 text-xs text-neutral-500">
              Move the camera to a nice spot, then save it. Saved views are used for photoreal
              images.
            </p>
          ) : (
            <ul className="max-h-72 space-y-0.5 overflow-y-auto">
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
                      className="min-w-0 flex-1 rounded border border-neutral-300 px-1.5 py-1 text-xs"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onGoToView(view)}
                      title="Go to this view"
                      className="min-w-0 flex-1 truncate rounded px-1.5 py-1 text-left text-xs text-neutral-800 hover:bg-neutral-100"
                    >
                      {view.name}
                      {view.mode === 'walk' && <span className="text-neutral-400"> · walk</span>}
                    </button>
                  )}
                  <button
                    type="button"
                    title="Rename"
                    onClick={() => {
                      setEditingId(view.id);
                      setDraft(view.name);
                    }}
                    className="rounded px-1 text-xs text-neutral-400 hover:text-neutral-900"
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    title="Delete"
                    onClick={() => removeView(view.id)}
                    className="rounded px-1 text-sm leading-none text-neutral-400 hover:text-red-600"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

import type { ReactNode } from 'react';
import type { CameraView } from '@dreamstudio/shared';
import { useEditorStore, type CameraMode } from './editorStore';
import { ViewsMenu } from './ViewsMenu';
import type { SaveStatus } from './useSceneAutosave';

interface EditorToolbarProps {
  saveStatus: SaveStatus;
  onRetrySave: () => void;
  onModeChange: (mode: CameraMode) => void;
  onResetView: () => void;
  onGoToView: (view: CameraView) => void;
  onRender: () => void;
  onVideo: () => void;
}

function ToolButton({
  active,
  disabled,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
        active ? 'bg-neutral-900 text-white' : 'text-neutral-700 hover:bg-neutral-100'
      } disabled:cursor-not-allowed disabled:text-neutral-300 disabled:hover:bg-transparent`}
    >
      {children}
    </button>
  );
}

const SAVE_LABELS: Record<SaveStatus, string> = {
  saved: 'All changes saved',
  unsaved: 'Unsaved changes…',
  saving: 'Saving…',
  error: 'Saving failed',
};

/** Camera mode, view reset, undo / redo, panels, and save status — floating over the 3D view. */
export function EditorToolbar({
  saveStatus,
  onRetrySave,
  onModeChange,
  onResetView,
  onGoToView,
  onRender,
  onVideo,
}: EditorToolbarProps) {
  const mode = useEditorStore((state) => state.mode);
  const canUndo = useEditorStore((state) => state.past.length > 0);
  const canRedo = useEditorStore((state) => state.future.length > 0);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const panel = useEditorStore((state) => state.panel);
  const setPanel = useEditorStore((state) => state.setPanel);
  const placingName = useEditorStore((state) =>
    state.placingModelId ? state.furnitureLibrary[state.placingModelId]?.name : undefined,
  );
  const hasSelectedObject = useEditorStore((state) => state.selectedObjectId !== null);

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-lg border border-neutral-200 bg-white/95 p-1 shadow-sm">
          <ToolButton
            active={mode === 'orbit'}
            title="Look at the room from outside"
            onClick={() => onModeChange('orbit')}
          >
            Orbit
          </ToolButton>
          <ToolButton
            active={mode === 'walk'}
            title="Walk through the room at eye height"
            onClick={() => onModeChange('walk')}
          >
            Walk
          </ToolButton>
          <span className="mx-1 h-4 w-px bg-neutral-200" />
          <ToolButton title="Back to the start view" onClick={onResetView}>
            Reset view
          </ToolButton>
          <ViewsMenu onGoToView={onGoToView} />
          <span className="mx-1 h-4 w-px bg-neutral-200" />
          <ToolButton title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
            Undo
          </ToolButton>
          <ToolButton title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
            Redo
          </ToolButton>
          <span className="mx-1 h-4 w-px bg-neutral-200" />
          <ToolButton
            active={panel === 'lighting'}
            title="Sun, environment, ceiling lights and LED strips"
            onClick={() => setPanel(panel === 'lighting' ? 'parts' : 'lighting')}
          >
            Lighting
          </ToolButton>
          <ToolButton
            active={panel === 'furniture'}
            title="Place furniture, lamps, plants and decor"
            onClick={() => setPanel(panel === 'furniture' ? 'parts' : 'furniture')}
          >
            Furniture
          </ToolButton>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRender}
            title="Make a photoreal image of this view"
            className="pointer-events-auto rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-neutral-700"
          >
            Photoreal image
          </button>
          <button
            type="button"
            onClick={onVideo}
            title="Make a walkthrough video through your saved views"
            className="pointer-events-auto rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 shadow-sm hover:bg-neutral-50"
          >
            Video
          </button>
          <div
            className={`pointer-events-auto flex items-center gap-2 rounded-md border bg-white/95 px-2.5 py-1 text-xs shadow-sm ${
              saveStatus === 'error'
                ? 'border-red-200 text-red-700'
                : 'border-neutral-200 text-neutral-600'
            }`}
          >
            {SAVE_LABELS[saveStatus]}
            {saveStatus === 'error' && (
              <button type="button" onClick={onRetrySave} className="font-medium underline">
                Retry
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
        <span className="rounded-md bg-black/60 px-3 py-1 text-center text-xs text-white">
          {placingName
            ? `Click a floor, counter or table to place ${placingName} · Esc to cancel`
            : hasSelectedObject && mode === 'orbit'
              ? 'Drag the arrows to move it · Delete removes it · Ctrl+D duplicates it'
              : mode === 'walk'
                ? 'Drag to look around · W A S D or arrow keys to move · hold Shift to go faster · click a part to select it'
                : 'Drag to rotate · right-drag to pan · scroll to zoom · click a part to select it · Shift+click to add more'}
        </span>
      </div>
    </>
  );
}

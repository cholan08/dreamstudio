import type { ReactNode } from 'react';
import {
  AlertTriangle,
  Armchair,
  Camera,
  Check,
  Clapperboard,
  CloudUpload,
  Footprints,
  House,
  Lightbulb,
  Loader2,
  Redo2,
  Rotate3d,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { CameraView } from '@dreamstudio/shared';
import { cx } from '../../components/ui';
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

/** A toolbar button: icon, optional label (shown on wide screens), tooltip. */
export function ToolButton({
  icon: Icon,
  label,
  active,
  disabled,
  title,
  onClick,
  showLabel = true,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  showLabel?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition',
        active
          ? 'bg-accent text-accent-fg shadow-sm'
          : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900',
        'disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent',
      )}
    >
      <Icon size={16} strokeWidth={2} />
      {showLabel && <span className="hidden @5xl:inline">{label}</span>}
    </button>
  );
}

function Group({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-neutral-200 bg-white/90 p-1 shadow-pop backdrop-blur-md">
      {children}
    </div>
  );
}

const SAVE: Record<SaveStatus, { label: string; icon: LucideIcon; spin?: boolean }> = {
  saved: { label: 'All changes saved', icon: Check },
  unsaved: { label: 'Unsaved changes…', icon: CloudUpload },
  saving: { label: 'Saving…', icon: Loader2, spin: true },
  error: { label: 'Saving failed', icon: AlertTriangle },
};

/** Camera, views, undo / redo, panels, output and save status — floating over the 3D view. */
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
  const save = SAVE[saveStatus];

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Group>
            <ToolButton
              icon={Rotate3d}
              label="Orbit"
              active={mode === 'orbit'}
              title="Orbit — look at the room from outside"
              onClick={() => onModeChange('orbit')}
            />
            <ToolButton
              icon={Footprints}
              label="Walk"
              active={mode === 'walk'}
              title="Walk — move through the room at eye height"
              onClick={() => onModeChange('walk')}
            />
            <span className="mx-1 h-5 w-px bg-neutral-200" />
            <ToolButton
              icon={House}
              label="Start view"
              title="Back to the start view"
              onClick={onResetView}
            />
            <ViewsMenu onGoToView={onGoToView} />
          </Group>
          <Group>
            <ToolButton
              icon={Undo2}
              label="Undo"
              showLabel={false}
              title="Undo (Ctrl+Z)"
              disabled={!canUndo}
              onClick={undo}
            />
            <ToolButton
              icon={Redo2}
              label="Redo"
              showLabel={false}
              title="Redo (Ctrl+Y)"
              disabled={!canRedo}
              onClick={redo}
            />
          </Group>
          <Group>
            <ToolButton
              icon={Lightbulb}
              label="Lighting"
              active={panel === 'lighting'}
              title="Lighting — sun, environment, ceiling lights, LED strips"
              onClick={() => setPanel(panel === 'lighting' ? 'parts' : 'lighting')}
            />
            <ToolButton
              icon={Armchair}
              label="Furniture"
              active={panel === 'furniture'}
              title="Furniture — place furniture, lamps, plants and decor"
              onClick={() => setPanel(panel === 'furniture' ? 'parts' : 'furniture')}
            />
          </Group>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            title={save.label}
            className={cx(
              'pointer-events-auto flex h-10 items-center gap-1.5 rounded-xl border bg-white/90 px-3 text-xs shadow-pop backdrop-blur-md',
              saveStatus === 'error'
                ? 'border-red-200 text-red-600'
                : 'border-neutral-200 text-neutral-500',
            )}
          >
            <save.icon size={14} className={save.spin ? 'animate-spin' : undefined} />
            <span className="hidden @6xl:inline">{save.label}</span>
            {saveStatus === 'error' && (
              <button type="button" onClick={onRetrySave} className="font-medium underline">
                Retry
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onVideo}
            title="Make a walkthrough video through your saved views"
            className="pointer-events-auto flex h-10 items-center gap-2 rounded-xl border border-neutral-200 bg-white/90 px-3.5 text-sm font-medium text-neutral-800 shadow-pop backdrop-blur-md transition hover:bg-neutral-100"
          >
            <Clapperboard size={16} />
            Video
          </button>
          <button
            type="button"
            onClick={onRender}
            title="Make a photoreal image of this view"
            className="pointer-events-auto flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg shadow-pop transition hover:brightness-110"
          >
            <Camera size={16} />
            Photoreal image
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-3">
        <span className="rounded-full border border-white/10 bg-black/65 px-4 py-1.5 text-center text-xs text-white/90 shadow-pop backdrop-blur-md">
          {placingName
            ? `Click a floor, counter or table to place ${placingName} · Esc to cancel`
            : hasSelectedObject && mode === 'orbit'
              ? 'Drag the arrows to move it · Delete removes it · Ctrl+D duplicates it'
              : mode === 'walk'
                ? 'Drag to look around · W A S D or arrow keys to move · Shift to go faster · click a part to select it'
                : 'Drag to rotate · right-drag to pan · scroll to zoom · click a part to select it · Shift+click to add more'}
        </span>
      </div>
    </>
  );
}

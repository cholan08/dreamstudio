import { useState, type ReactNode } from 'react';
import { Footprints, House, Lightbulb, Minus, Plus, Rotate3d, Scan, X } from 'lucide-react';
import { cx } from '../../../components/ui';
import { zoomCamera } from '../cameraBridge';
import { useEditorStore, type CameraMode } from '../editorStore';
import { lightTemplate } from '../lightFixtures';
import { Key } from './controls';

const HINT_KEY = 'dreamstudio.hints';

function DockButton({
  active,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition',
        active
          ? 'bg-accent text-accent-fg shadow-sm'
          : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900',
      )}
    >
      {children}
    </button>
  );
}

/**
 * Bottom of the 3D view: camera modes, top view, start view, zoom, and a line of short
 * instructions for what can be done right now.
 */
export function CameraDock({
  onModeChange,
  onResetView,
  onTopView,
  inspectorOpen,
}: {
  onModeChange: (mode: CameraMode) => void;
  onResetView: () => void;
  onTopView: () => void;
  /** The settings panel covers the right side: keep the dock clear of it. */
  inspectorOpen?: boolean;
}) {
  const mode = useEditorStore((state) => state.mode);
  const [hints, setHints] = useState(() => localStorage.getItem(HINT_KEY) !== 'off');
  const toggleHints = (on: boolean) => {
    setHints(on);
    localStorage.setItem(HINT_KEY, on ? 'on' : 'off');
  };

  return (
    <div
      className={cx(
        'pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 px-3',
        inspectorOpen && 'pr-[21.5rem]',
      )}
    >
      {hints && <HintBar onHide={() => toggleHints(false)} />}
      <div className="pointer-events-auto flex items-center gap-0.5 rounded-2xl border border-neutral-200 bg-white/90 p-1 shadow-pop backdrop-blur-md">
        <DockButton
          active={mode === 'orbit'}
          title="Orbit — look at the room from outside"
          onClick={() => onModeChange('orbit')}
        >
          <Rotate3d size={16} /> Orbit
        </DockButton>
        <DockButton
          active={mode === 'walk'}
          title="Walk — move through the room at eye height"
          onClick={() => onModeChange('walk')}
        >
          <Footprints size={16} /> Walk
        </DockButton>
        <span className="mx-1 h-5 w-px bg-neutral-200" />
        <DockButton title="Look straight down at the room" onClick={onTopView}>
          <Scan size={16} /> Top
        </DockButton>
        <DockButton title="Back to the start view" onClick={onResetView}>
          <House size={16} />
        </DockButton>
        <span className="mx-1 h-5 w-px bg-neutral-200" />
        <DockButton title="Zoom out (or move back)" onClick={() => zoomCamera(-1)}>
          <Minus size={16} />
        </DockButton>
        <DockButton title="Zoom in (or move forward)" onClick={() => zoomCamera(1)}>
          <Plus size={16} />
        </DockButton>
        {!hints && (
          <DockButton title="Show instructions" onClick={() => toggleHints(true)}>
            <Lightbulb size={16} />
          </DockButton>
        )}
      </div>
    </div>
  );
}

const MODIFIERS = new Set(['Ctrl', 'Shift', 'Alt']);

/** What to do now (one sentence) and the keys / mouse actions that help, e.g. Shift + Click = add. */
interface Hint {
  title: ReactNode;
  keys: [keys: string[], action: string][];
}

/** The instructions for the current situation. */
export function currentHint(state: {
  mode: 'orbit' | 'walk';
  placing: { kind: string } | null;
  placingName?: string;
  /** Where the light being placed goes. */
  placingLightMount?: 'ceiling' | 'wall' | 'floor' | 'surface';
  selectedItemKind: string | null;
  selectedCount: number;
}): Hint {
  const { placing, selectedItemKind, selectedCount } = state;
  if (placing?.kind === 'object') {
    return {
      title: (
        <>
          Click a floor, counter or table to place{' '}
          <span className="text-accent">{state.placingName ?? 'the model'}</span>
        </>
      ),
      keys: [[['Esc'], 'cancel']],
    };
  }
  if (placing?.kind === 'light') {
    const mount = state.placingLightMount;
    return {
      title:
        mount === 'wall'
          ? 'Click on a wall where the light goes'
          : mount === 'ceiling'
            ? 'Click where the light goes — it is fixed to the ceiling above'
            : 'Click a floor, table or counter for the lamp',
      keys: [[['Esc'], 'cancel']],
    };
  }
  if (placing?.kind === 'ceiling') {
    return {
      title: 'Click in the room where the false ceiling goes, or on one to change it',
      keys: [[['Esc'], 'cancel']],
    };
  }
  if (placing?.kind === 'window' || placing?.kind === 'panel') {
    return {
      title: `Click on a wall where the ${placing.kind === 'window' ? 'window' : 'wall panel'} goes`,
      keys: [[['Esc'], 'cancel']],
    };
  }
  if (selectedItemKind === 'object') {
    return {
      title: 'Drag it across the floor — or use the arrows',
      keys: [
        [['R'], 'turn'],
        [['Ctrl', 'D'], 'copy'],
        [['Del'], 'delete'],
        [['Esc'], 'done'],
      ],
    };
  }
  if (selectedItemKind) {
    return {
      title: 'Drag the arrows to move it',
      keys: [
        [['Ctrl', 'D'], 'copy'],
        [['Del'], 'delete'],
        [['Esc'], 'done'],
      ],
    };
  }
  if (selectedCount > 0) {
    return {
      title: 'Pick a material on the left — or drag one onto a part',
      keys: [
        [['Shift', 'Click'], 'add a part'],
        [['O'], 'open doors'],
        [['Esc'], 'clear'],
      ],
    };
  }
  if (state.mode === 'walk') {
    return {
      title: 'Walk through the room',
      keys: [
        [['W', 'A', 'S', 'D'], 'move'],
        [['Drag'], 'look around'],
        [['Shift'], 'faster'],
        [['Click'], 'select'],
      ],
    };
  }
  return {
    title: 'Click a part to select it',
    keys: [
      [['Ctrl', 'Click'], 'whole cabinet'],
      [['Drag'], 'turn'],
      [['Scroll'], 'zoom'],
    ],
  };
}

/** One clear line of instructions for the current situation, with keys. */
function HintBar({ onHide }: { onHide: () => void }) {
  const mode = useEditorStore((state) => state.mode);
  const placing = useEditorStore((state) => state.placing);
  const selectedItemKind = useEditorStore((state) => state.selectedItem?.kind ?? null);
  const selectedCount = useEditorStore((state) => state.selected.length);
  const placingName = useEditorStore((state) =>
    state.placing?.kind === 'object'
      ? state.furnitureLibrary[state.placing.modelId]?.name
      : undefined,
  );
  const placingLightMount = useEditorStore((state) =>
    state.placing?.kind === 'light' ? lightTemplate(state.placing.template).mount : undefined,
  );
  const hint = currentHint({
    mode,
    placing,
    placingName,
    placingLightMount,
    selectedItemKind,
    selectedCount,
  });

  return (
    <div
      role="status"
      className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl border border-neutral-300 bg-white/95 py-2 pr-2 pl-3.5 shadow-pop backdrop-blur-md"
    >
      <Lightbulb size={16} className="shrink-0 text-accent" aria-hidden />
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] leading-5 text-neutral-700">
        <span className="font-semibold text-neutral-900">{hint.title}</span>
        {hint.keys.map(([keys, action]) => (
          <span key={action} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-flex items-center gap-0.5">
              {keys.map((key, index) => (
                <span key={key} className="inline-flex items-center gap-0.5">
                  {/* "Ctrl + D", but W A S D side by side */}
                  {index > 0 && MODIFIERS.has(keys[index - 1]!) && (
                    <span className="px-0.5 text-neutral-500">+</span>
                  )}
                  <Key>{key}</Key>
                </span>
              ))}
            </span>
            {action}
          </span>
        ))}
      </p>
      <button
        type="button"
        onClick={onHide}
        title="Hide instructions (the bulb on the bar below shows them again)"
        aria-label="Hide instructions"
        className="shrink-0 rounded-lg p-1 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
      >
        <X size={14} />
      </button>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { DoorClosed, DoorOpen, Footprints, Lightbulb, Rotate3d, X } from 'lucide-react';
import type { CameraView } from '@dreamstudio/shared';
import { cx } from '../../../components/ui';
import { useEditorStore, type CameraMode } from '../editorStore';
import { LightSwitches, MoodButtons, useLightGroups } from './LightSwitches';

/**
 * Presenting to the customer: full screen, only the room. Saved views along the bottom,
 * camera mode, doors, light moods and switches, and the way back (Esc).
 */
export function PresentBar({
  onGoToView,
  onModeChange,
}: {
  onGoToView: (view: CameraView) => void;
  onModeChange: (mode: CameraMode) => void;
}) {
  const views = useEditorStore((state) => state.views);
  const mode = useEditorStore((state) => state.mode);
  const model = useEditorStore((state) => state.model);
  const openDoors = useEditorStore((state) => state.openDoors);
  const setDoorsOpen = useEditorStore((state) => state.setDoorsOpen);
  const setPresenting = useEditorStore((state) => state.setPresenting);
  const lightGroups = useLightGroups();
  const [lightsOpen, setLightsOpen] = useState(false);
  const doorIds = Object.keys(model?.doors ?? {});
  const anyOpen = doorIds.some((id) => openDoors[id]);

  // Full screen while presenting; leaving full screen (Esc) ends presenting.
  useEffect(() => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    const onChange = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [setPresenting]);

  const pill =
    'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-on-dark/90 transition hover:bg-on-dark/15 hover:text-on-dark';
  const heading = 'mb-2 text-[11px] font-semibold tracking-wide text-on-dark/60 uppercase';

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center gap-2 px-4">
      {lightsOpen && (
        <div
          role="dialog"
          aria-label="Lights"
          className="pointer-events-auto w-[23rem] max-w-full rounded-2xl border border-on-dark/15 bg-black/70 p-3.5 shadow-pop backdrop-blur-md"
        >
          <p className={heading}>Mood</p>
          <MoodButtons dark />
          {lightGroups.length > 0 && (
            <>
              <p className={cx(heading, 'mt-4')}>Switches</p>
              <LightSwitches dark />
            </>
          )}
        </div>
      )}
      <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-on-dark/15 bg-black/70 p-1 shadow-pop backdrop-blur-md">
        {views.map((view) => (
          <button key={view.id} type="button" onClick={() => onGoToView(view)} className={pill}>
            {view.name}
          </button>
        ))}
        {views.length > 0 && <span className="mx-1 h-5 w-px bg-on-dark/25" />}
        <button
          type="button"
          onClick={() => onModeChange(mode === 'orbit' ? 'walk' : 'orbit')}
          className={pill}
          title="Switch between looking from outside and walking inside"
        >
          {mode === 'orbit' ? <Footprints size={15} /> : <Rotate3d size={15} />}
          {mode === 'orbit' ? 'Walk in' : 'Outside view'}
        </button>
        {doorIds.length > 0 && (
          <button type="button" onClick={() => setDoorsOpen(doorIds, !anyOpen)} className={pill}>
            {anyOpen ? <DoorClosed size={15} /> : <DoorOpen size={15} />}
            {anyOpen ? 'Close doors' : 'Open doors'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setLightsOpen((open) => !open)}
          aria-expanded={lightsOpen}
          className={cx(pill, lightsOpen && 'bg-on-dark/15 text-on-dark')}
          title="Moods, switches and dimmers"
        >
          <Lightbulb size={15} /> Lights
        </button>
        <button
          type="button"
          onClick={() => setPresenting(false)}
          className={cx(pill, 'bg-on-dark/15')}
          title="Stop presenting (Esc)"
        >
          <X size={15} /> Exit
        </button>
      </div>
    </div>
  );
}

import type { LightGroup } from '@dreamstudio/shared';
import { Moon, Sun, Sunrise, Sunset, type LucideIcon } from 'lucide-react';
import { cx } from '../../../components/ui';
import { useEditorStore } from '../editorStore';
import { LIGHT_GROUPS, lightGroupOf } from '../lightGroups';
import { MOODS } from '../lightingMoods';

const MOOD_ICONS: Record<string, LucideIcon> = {
  morning: Sunrise,
  day: Sun,
  evening: Sunset,
  night: Moon,
};

/** The four one-click moods. `dark` = on a dark overlay (Present mode). */
export function MoodButtons({ dark }: { dark?: boolean }) {
  const mood = useEditorStore((state) => state.lighting.mood ?? null);
  const applyMood = useEditorStore((state) => state.applyMood);
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {MOODS.map((item) => {
        const Icon = MOOD_ICONS[item.id]!;
        const active = mood === item.id;
        return (
          <button
            key={item.id}
            type="button"
            title={item.description}
            onClick={() => applyMood(item.id)}
            className={cx(
              'flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[11px] font-medium transition',
              dark
                ? active
                  ? 'border-accent bg-accent text-accent-fg'
                  : 'border-on-dark/20 text-on-dark/90 hover:bg-on-dark/10'
                : active
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-neutral-200 text-neutral-700 hover:border-neutral-400 hover:bg-neutral-50',
            )}
          >
            <Icon size={18} />
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/** Which switch groups have lights in this room, and how many. */
export function useLightGroups(): { id: LightGroup; label: string; count: number }[] {
  const lights = useEditorStore((state) => state.lighting.lights);
  const ceilings = useEditorStore((state) => state.ceilings);
  const counts = new Map<LightGroup, number>();
  for (const light of lights) {
    const group = lightGroupOf(light);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  const coves = ceilings.filter(
    (ceiling) =>
      ceiling.coveLight.enabled && (ceiling.template === 'border' || ceiling.template === 'tray'),
  ).length;
  if (coves > 0) counts.set('cove', coves);
  return LIGHT_GROUPS.filter((group) => counts.has(group.id)).map((group) => ({
    ...group,
    count: counts.get(group.id) ?? 0,
  }));
}

/** On / off switch and dimmer for every group of lights, like a wall of switches. */
export function LightSwitches({ dark }: { dark?: boolean }) {
  const switches = useEditorStore((state) => state.lighting.switches);
  const setSwitch = useEditorStore((state) => state.setSwitch);
  const groups = useLightGroups();
  if (groups.length === 0) {
    return (
      <p className={cx('text-xs', dark ? 'text-on-dark/70' : 'text-neutral-500')}>
        No lights yet — add some below.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {groups.map((group) => {
        const state = switches?.[group.id] ?? { on: true, dim: 1 };
        return (
          <li key={group.id} className="flex items-center gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={state.on}
              aria-label={`${group.label} on / off`}
              onClick={() => setSwitch(group.id, { on: !state.on })}
              className={cx(
                'relative h-5 w-9 shrink-0 rounded-full transition',
                state.on ? 'bg-accent' : dark ? 'bg-on-dark/25' : 'bg-neutral-300',
              )}
            >
              <span
                className={cx(
                  'absolute top-0.5 h-4 w-4 rounded-full bg-on-dark shadow transition-all',
                  state.on ? 'left-[18px]' : 'left-0.5',
                )}
              />
            </button>
            <span
              className={cx(
                'w-28 shrink-0 truncate text-xs',
                dark ? 'text-on-dark/90' : 'text-neutral-800',
                !state.on && 'opacity-50',
              )}
              title={group.label}
            >
              {group.label}
              <span className={dark ? 'text-on-dark/50' : 'text-neutral-400'}> {group.count}</span>
            </span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={state.dim}
              disabled={!state.on}
              aria-label={`${group.label} dimmer`}
              onChange={(event) =>
                setSwitch(group.id, { dim: Number(event.target.value) }, `dim-${group.id}`)
              }
              className="min-w-0 flex-1 disabled:opacity-40"
            />
            <span
              className={cx(
                'w-9 shrink-0 text-right text-[11px] tabular-nums',
                dark ? 'text-on-dark/70' : 'text-neutral-500',
              )}
            >
              {state.on ? `${Math.round(state.dim * 100)}%` : 'off'}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

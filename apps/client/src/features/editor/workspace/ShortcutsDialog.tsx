import { Keyboard, X } from 'lucide-react';
import { TOOLS } from './tools';

const GROUPS: { title: string; rows: [string, string][] }[] = [
  {
    title: 'Select',
    rows: [
      ['Click', 'Select a part, piece of furniture, light, ceiling or window'],
      ['Ctrl + click', 'Select the whole cabinet'],
      ['Shift + click', 'Add to / remove from the selection'],
      ['Ctrl + A', 'Select everything visible'],
      ['Esc', 'Cancel placing, clear the selection, leave presenting'],
    ],
  },
  {
    title: 'Edit',
    rows: [
      ['Ctrl + Z / Ctrl + Y', 'Undo / redo'],
      ['Delete', 'Delete the selected furniture, light, ceiling or window'],
      ['Ctrl + D', 'Duplicate it'],
      ['G / R', 'Move / turn handle'],
      ['O or double-click', 'Open or close the selected doors'],
    ],
  },
  {
    title: 'Camera',
    rows: [
      ['Drag', 'Orbit: turn around the room · Walk: look around'],
      ['Right-drag', 'Orbit: pan'],
      ['Scroll', 'Orbit: zoom to the mouse pointer · Walk: step forward / back'],
      ['W A S D, arrows', 'Walk around (Shift = faster)'],
      ['P', 'Present full screen'],
    ],
  },
];

/** All keyboard shortcuts of the 3D workspace. */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const tools = TOOLS.filter((tool) => tool.key).map(
    (tool) => [tool.key!, tool.label] as [string, string],
  );
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-full w-full max-w-2xl overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-5 shadow-pop"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
            <Keyboard size={16} /> Keyboard and mouse
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {[...GROUPS, { title: 'Tools', rows: tools }].map((group) => (
            <section key={group.title}>
              <h3 className="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">
                {group.title}
              </h3>
              <dl className="mt-2 space-y-1.5 text-xs">
                {group.rows.map(([keys, what]) => (
                  <div key={keys} className="flex gap-3">
                    <dt className="w-32 shrink-0 font-medium text-neutral-900">{keys}</dt>
                    <dd className="text-neutral-600">{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

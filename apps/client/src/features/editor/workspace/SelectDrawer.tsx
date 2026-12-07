import {
  DoorClosed,
  DoorOpen,
  Eye,
  MousePointerClick,
  SquareDashedMousePointer,
} from 'lucide-react';
import type { ImportReport } from '@dreamstudio/shared';
import { cx } from '../../../components/ui';
import { CategoryPanel } from '../../viewer/CategoryPanel';
import type { CategoryVisibility } from '../../viewer/categories';
import { useEditorStore } from '../editorStore';
import { selectionGroups } from '../selectionGroups';
import { Section } from './controls';

interface SelectDrawerProps {
  report: ImportReport | null;
  visibility: CategoryVisibility;
  onVisibilityChange: (visibility: CategoryVisibility) => void;
  onVisibilityReset: () => void;
}

const HOW_TO: [string, string][] = [
  ['Click', 'one part'],
  ['Ctrl + click', 'the whole cabinet'],
  ['Shift + click', 'add or remove parts'],
  ['Ctrl + A', 'everything visible'],
  ['Double-click', 'open or close a door'],
  ['Esc', 'clear the selection'],
];

/** Select tool: how selecting works, ready-made groups, doors, and showing / hiding parts. */
export function SelectDrawer({
  report,
  visibility,
  onVisibilityChange,
  onVisibilityReset,
}: SelectDrawerProps) {
  const model = useEditorStore((state) => state.model);
  const selected = useEditorStore((state) => state.selected);
  const select = useEditorStore((state) => state.select);
  const toggleSelect = useEditorStore((state) => state.toggleSelect);
  const openDoors = useEditorStore((state) => state.openDoors);
  const setDoorsOpen = useEditorStore((state) => state.setDoorsOpen);

  const groups = model ? selectionGroups(model, visibility) : [];
  const selectedSet = new Set(selected);
  const doorIds = Object.keys(model?.doors ?? {});
  const openCount = doorIds.filter((id) => openDoors[id]).length;

  return (
    <>
      <Section title="How to select" icon={MousePointerClick}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
          {HOW_TO.map(([keys, what]) => (
            <div key={keys} className="contents">
              <dt className="font-medium whitespace-nowrap text-neutral-800">{keys}</dt>
              <dd className="text-neutral-500">{what}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Select a group" icon={SquareDashedMousePointer}>
        {groups.length === 0 ? (
          <p className="text-xs text-neutral-500">No cabinet groups found in this design.</p>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {groups.map((group) => {
              const all = group.keys.every((key) => selectedSet.has(key));
              return (
                <button
                  key={group.id}
                  type="button"
                  title="Click to select · Shift+click to add to the selection"
                  onClick={(event) =>
                    event.shiftKey ? toggleSelect(group.keys) : select(group.keys)
                  }
                  className={cx(
                    'flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-left text-xs transition',
                    all
                      ? 'border-accent bg-accent-soft text-neutral-900'
                      : 'border-neutral-200 text-neutral-700 hover:border-neutral-400 hover:bg-neutral-50',
                  )}
                >
                  <span className="truncate">{group.label}</span>
                  <span className="shrink-0 text-[10px] text-neutral-400 tabular-nums">
                    {group.keys.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Section>

      {doorIds.length > 0 && (
        <Section title={`Doors (${doorIds.length})`} icon={DoorOpen}>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setDoorsOpen(doorIds, true)}
              disabled={openCount === doorIds.length}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:opacity-40"
            >
              <DoorOpen size={14} /> Open all
            </button>
            <button
              type="button"
              onClick={() => setDoorsOpen(doorIds, false)}
              disabled={openCount === 0}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:opacity-40"
            >
              <DoorClosed size={14} /> Close all
            </button>
          </div>
          <p className="text-xs text-neutral-500">
            Or double-click a door. The hinge side comes from the handle’s position.
          </p>
        </Section>
      )}

      {report && (
        <Section title="Show and hide parts" icon={Eye}>
          <CategoryPanel
            categories={report.categories}
            visibility={visibility}
            onChange={onVisibilityChange}
            onReset={onVisibilityReset}
          />
        </Section>
      )}
    </>
  );
}

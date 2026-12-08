import { Keyboard } from 'lucide-react';
import { useAiStatus } from '../../../api/ai';
import { cx } from '../../../components/ui';
import { aiAvailability } from '../../ai/availability';
import { useEditorStore } from '../editorStore';
import { TOOLS, type ToolInfo } from './tools';

/**
 * The tools down the left side. The active tool is clearly marked (accent colour and a bar);
 * clicking it again folds its drawer away for more room.
 */
export function ToolRail({ onShowShortcuts }: { onShowShortcuts: () => void }) {
  const tool = useEditorStore((state) => state.tool);
  const drawerOpen = useEditorStore((state) => state.drawerOpen);
  const setTool = useEditorStore((state) => state.setTool);
  // The Assistant shows only when the company has AI features on.
  const aiStatus = useAiStatus();
  const assistantVisible = aiAvailability(aiStatus.data, 'claude').visible;

  const button = (info: ToolInfo) => {
    const active = tool === info.id;
    const Icon = info.icon;
    return (
      <button
        key={info.id}
        type="button"
        onClick={() => setTool(info.id)}
        title={`${info.label}${info.key ? ` (${info.key})` : ''} — ${info.description}`}
        aria-pressed={active}
        className={cx(
          'group relative flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-medium transition',
          active
            ? 'bg-accent-soft text-accent'
            : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900',
        )}
      >
        {/* Bar on the left edge marks the active tool, also when its drawer is folded. */}
        <span
          className={cx(
            'absolute top-2 bottom-2 -left-2 w-1 rounded-r-full transition',
            active ? 'bg-accent' : 'bg-transparent',
          )}
        />
        <span
          className={cx(
            'flex h-9 w-9 items-center justify-center rounded-lg transition',
            active && drawerOpen && 'bg-accent text-accent-fg shadow-sm',
            active && !drawerOpen && 'ring-1 ring-accent',
          )}
        >
          <Icon size={19} strokeWidth={2} />
        </span>
        <span className="leading-none">{info.label}</span>
      </button>
    );
  };

  const group = (name: ToolInfo['group']) =>
    TOOLS.filter(
      (info) => info.group === name && (info.id !== 'assistant' || assistantVisible),
    ).map(button);

  return (
    <nav className="flex w-[72px] shrink-0 flex-col items-stretch gap-1 overflow-y-auto border-r border-neutral-200 bg-white px-2 py-3">
      {group('design')}
      <span className="mx-2 my-1.5 h-px bg-neutral-200" />
      {group('output')}
      <div className="mt-auto flex flex-col gap-1 pt-3">
        {group('project')}
        <button
          type="button"
          onClick={onShowShortcuts}
          title="Keyboard shortcuts (?)"
          className="flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
        >
          <span className="flex h-9 w-9 items-center justify-center">
            <Keyboard size={18} />
          </span>
          Keys
        </button>
      </div>
    </nav>
  );
}

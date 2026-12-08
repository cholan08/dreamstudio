import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, CircleSlash, Send, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { MAX_ASSISTANT_MESSAGE, MAX_ASSISTANT_RECENT } from '@dreamstudio/shared';
import { useAiStatus, useAskAssistant } from '../../../api/ai';
import { Button, cx, Spinner } from '../../../components/ui';
import { useAssistantChat, type ChatTurn } from '../../ai/assistantChat';
import { runAssistantCommands } from '../../ai/assistantRunner';
import { aiAvailability } from '../../ai/availability';
import { sceneSummary } from '../../ai/sceneSummary';
import type { CategoryVisibility } from '../../viewer/categories';
import { useEditorStore } from '../editorStore';
import { selectionGroups } from '../selectionGroups';
import { Section, Tip } from './controls';

const EXAMPLES = [
  'Make the base unit doors dark walnut',
  'Evening mood, pendants at 40 %',
  'Light this room for me',
  'LED strips under the wall units',
  'Paint the walls a warm off-white',
  'Add a plant',
];

/**
 * Assistant tool: the designer types what to change; Claude answers with commands that run as
 * one undo step. Nothing is applied that the designer did not ask for in the message.
 */
export function AssistantDrawer({ visibility }: { visibility: CategoryVisibility }) {
  const status = useAiStatus();
  const availability = aiAvailability(status.data, 'claude');
  const importId = useEditorStore((state) => state.importId);
  const revision = useEditorStore((state) => state.revision);
  const undo = useEditorStore((state) => state.undo);
  const turns = useAssistantChat((state) => state.turns);
  const forImport = useAssistantChat((state) => state.forImport);
  const add = useAssistantChat((state) => state.add);
  const update = useAssistantChat((state) => state.update);
  const clear = useAssistantChat((state) => state.clear);
  const ask = useAskAssistant();
  const [text, setText] = useState('');
  const listEnd = useRef<HTMLDivElement>(null);

  useEffect(() => forImport(importId), [forImport, importId]);
  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: 'nearest' });
  }, [turns.length, ask.isPending]);

  if (status.isPending) return <Spinner label="Loading…" />;
  if (!availability.visible) {
    return (
      <Tip>
        AI features are turned off for your company. An admin can turn them on on the Company page.
      </Tip>
    );
  }

  const disabled = Boolean(availability.disabledReason) || ask.isPending || !importId;

  const send = (message: string) => {
    const trimmed = message.trim();
    const state = useEditorStore.getState();
    if (!trimmed || disabled || !state.model || !importId) return;
    const recent = turns
      .filter((turn) => !turn.error)
      .slice(-MAX_ASSISTANT_RECENT)
      .map((turn) => ({ role: turn.role, text: turn.text.slice(0, 2000) }));
    const scene = sceneSummary({
      model: state.model,
      work: state,
      selected: state.selected,
      library: state.library,
      aliases: state.aliases,
      furnitureLibrary: state.furnitureLibrary,
      groups: selectionGroups(state.model, visibility),
    });
    add({ role: 'designer', text: trimmed });
    setText('');
    ask.mutate(
      { importId, message: trimmed, recent, scene },
      {
        onSuccess: (response) => {
          const current = useEditorStore.getState();
          if (current.importId !== importId || !current.model) {
            add({
              role: 'assistant',
              text: 'Another version was opened meanwhile, so nothing was changed.',
              error: true,
            });
            return;
          }
          const { results, changed } = runAssistantCommands(
            response.commands,
            selectionGroups(current.model, visibility),
          );
          add({
            role: 'assistant',
            text: response.reply || (changed ? 'Done.' : 'Nothing was changed.'),
            results,
            dropped: response.dropped,
            ...(changed ? { revisionAfter: useEditorStore.getState().revision } : {}),
          });
        },
        onError: (error) => add({ role: 'assistant', text: error.message, error: true }),
      },
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter makes a new line. Keys typed here never reach the editor shortcuts.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send(text);
    }
  };

  const undoTurn = (turn: ChatTurn) => {
    undo();
    update(turn.id, { undone: true });
  };

  return (
    <>
      {status.data?.testMode && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Test mode: {status.data.testMode}. Use test designs only.
        </p>
      )}
      {availability.disabledReason && (
        <p className="rounded-lg bg-neutral-100 px-3 py-2 text-xs text-neutral-600">
          {availability.disabledReason}
        </p>
      )}

      <Section
        title="Assistant"
        icon={Sparkles}
        action={
          turns.length > 0 && (
            <button
              type="button"
              onClick={clear}
              className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900"
              title="Start a new conversation"
            >
              <Trash2 size={13} /> Clear
            </button>
          )
        }
      >
        {turns.length === 0 ? (
          <>
            <Tip>
              Tell the assistant what to change: materials and colours of cabinet groups, moods,
              light switches, cabinet LEDs, false ceilings, the view outside, furniture. All its
              changes are one Undo.
            </Tip>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  disabled={disabled}
                  onClick={() => setText(example)}
                  className="rounded-full border border-neutral-200 px-2.5 py-1 text-xs text-neutral-700 transition hover:border-neutral-300 hover:bg-neutral-50 disabled:opacity-50"
                >
                  {example}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-2.5">
            {turns.map((turn) =>
              turn.role === 'designer' ? (
                <p
                  key={turn.id}
                  className="ml-6 rounded-xl rounded-br-sm bg-accent-soft px-3 py-2 text-sm whitespace-pre-wrap text-neutral-900"
                >
                  {turn.text}
                </p>
              ) : (
                <AssistantTurn
                  key={turn.id}
                  turn={turn}
                  canUndo={turn.revisionAfter === revision}
                  onUndo={() => undoTurn(turn)}
                />
              ),
            )}
            {ask.isPending && <Spinner label="Thinking…" />}
            <div ref={listEnd} />
          </div>
        )}
      </Section>

      <div className="space-y-2">
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, MAX_ASSISTANT_MESSAGE))}
          onKeyDown={onKeyDown}
          disabled={disabled}
          rows={3}
          placeholder="e.g. Make the wall unit doors white gloss"
          className="w-full resize-none rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none disabled:opacity-60"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-neutral-400">
            Enter sends · a few cents per message
          </span>
          <Button
            variant="primary"
            size="sm"
            icon={Send}
            loading={ask.isPending}
            disabled={disabled || !text.trim()}
            onClick={() => send(text)}
          >
            Send
          </Button>
        </div>
      </div>
    </>
  );
}

function AssistantTurn({
  turn,
  canUndo,
  onUndo,
}: {
  turn: ChatTurn;
  canUndo: boolean;
  onUndo: () => void;
}) {
  return (
    <div
      className={cx(
        'mr-6 space-y-2 rounded-xl rounded-bl-sm border px-3 py-2 text-sm',
        turn.error
          ? 'border-red-200 bg-red-50 text-red-700'
          : 'border-neutral-200 bg-neutral-50 text-neutral-800',
      )}
    >
      <p className="whitespace-pre-wrap">{turn.text}</p>
      {turn.results && turn.results.length > 0 && (
        <ul className="space-y-1 text-xs">
          {turn.results.map((result, index) => (
            <li key={index} className="flex gap-1.5">
              {result.done ? (
                <Check size={13} className="mt-0.5 shrink-0 text-accent" />
              ) : (
                <CircleSlash size={13} className="mt-0.5 shrink-0 text-neutral-400" />
              )}
              <span
                className={cx(!result.done && 'text-neutral-500', turn.undone && 'line-through')}
              >
                {result.label}
                {result.note && <span className="text-neutral-500"> — {result.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {Boolean(turn.dropped) && (
        <p className="text-xs text-neutral-500">
          {turn.dropped} suggested change{turn.dropped === 1 ? '' : 's'} named something not in the
          libraries and {turn.dropped === 1 ? 'was' : 'were'} left out.
        </p>
      )}
      {turn.revisionAfter !== undefined &&
        (turn.undone ? (
          <p className="text-xs text-neutral-500">Undone.</p>
        ) : (
          <Button
            size="sm"
            icon={Undo2}
            disabled={!canUndo}
            title={
              canUndo ? 'Undo these changes' : 'Other changes came after — use Undo in the top bar'
            }
            onClick={onUndo}
          >
            Undo
          </Button>
        ))}
    </div>
  );
}

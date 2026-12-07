import { LayoutTemplate, PanelTop, Trash2 } from 'lucide-react';
import { MAX_CEILINGS } from '@dreamstudio/shared';
import { cx } from '../../../components/ui';
import { CEILING_TEMPLATES, ceilingTemplateName } from '../ceilings';
import { setDragPayload } from '../dragPayload';
import { isItem, useEditorStore } from '../editorStore';
import { LibraryCard, Section, Tip } from './controls';
import { CeilingPicture } from './TemplatePictures';

/** Ceiling tool: false-ceiling templates to place, and the ones in the room. */
export function CeilingDrawer() {
  const ceilings = useEditorStore((state) => state.ceilings);
  const placing = useEditorStore((state) => state.placing);
  const selectedItem = useEditorStore((state) => state.selectedItem);
  const mode = useEditorStore((state) => state.mode);
  const startPlacing = useEditorStore((state) => state.startPlacing);
  const selectItem = useEditorStore((state) => state.selectItem);
  const removeItem = useEditorStore((state) => state.removeItem);
  const full = ceilings.length >= MAX_CEILINGS;
  const placingTemplate = placing?.kind === 'ceiling' ? placing.template : null;

  return (
    <>
      <p className="rounded-lg bg-neutral-100 px-3 py-2 text-xs text-neutral-600">
        {placingTemplate
          ? `Click in the room where the ${ceilingTemplateName(placingTemplate).toLowerCase()} goes, or on a ceiling to change it · Esc cancels.`
          : 'Pick a template, then click in the room (or drag it in). On a ceiling that is already there, it changes that one. Size, drop and finish are on the right.'}
      </p>

      <Section title="Templates" icon={LayoutTemplate}>
        <div className="grid grid-cols-2 gap-2">
          {CEILING_TEMPLATES.map((template) => (
            <LibraryCard
              key={template.id}
              title={template.name}
              subtitle={template.description}
              active={placingTemplate === template.id}
              disabled={full}
              onClick={() =>
                startPlacing(
                  placingTemplate === template.id
                    ? null
                    : { kind: 'ceiling', template: template.id },
                )
              }
              onDragStart={(event) =>
                setDragPayload(event, { kind: 'ceiling', template: template.id })
              }
            >
              <CeilingPicture template={template.id} />
            </LibraryCard>
          ))}
        </div>
        {mode === 'orbit' && (
          <Tip>
            From outside the room, false ceilings show see-through while you edit them. Switch to
            Walk to see them as they are.
          </Tip>
        )}
      </Section>

      {ceilings.length > 0 && (
        <Section title={`In this room (${ceilings.length})`} icon={PanelTop}>
          <ul className="space-y-0.5">
            {ceilings.map((ceiling, index) => (
              <li key={ceiling.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => selectItem({ kind: 'ceiling', id: ceiling.id })}
                  className={cx(
                    'min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-xs transition',
                    isItem(selectedItem, 'ceiling', ceiling.id)
                      ? 'bg-accent-soft text-neutral-900'
                      : 'text-neutral-700 hover:bg-neutral-100',
                  )}
                >
                  {index + 1}. {ceilingTemplateName(ceiling.template)} · {ceiling.widthM.toFixed(2)}{' '}
                  × {ceiling.depthM.toFixed(2)} m
                </button>
                <button
                  type="button"
                  title="Remove"
                  onClick={() => removeItem({ kind: 'ceiling', id: ceiling.id })}
                  className="rounded-md p-1 text-neutral-400 opacity-0 transition group-hover:opacity-100 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

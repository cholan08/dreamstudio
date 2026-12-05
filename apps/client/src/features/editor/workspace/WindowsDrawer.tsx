import type { ReactNode } from 'react';
import { BrickWall, Grid2x2, LayoutTemplate, Mountain, Trash2 } from 'lucide-react';
import { MAX_WALL_PANELS, MAX_WINDOWS, type OutsideScene } from '@dreamstudio/shared';
import { cx } from '../../../components/ui';
import { setDragPayload } from '../dragPayload';
import { isItem, useEditorStore, type ItemRef } from '../editorStore';
import { WALL_PANEL_TEMPLATES, wallPanelTemplate } from '../wallPanels';
import { WINDOW_TEMPLATES, windowTemplate } from '../windows';
import { LibraryCard, Section, Slider, Tip } from './controls';
import { PanelPicture, WindowPicture } from './TemplatePictures';

const SCENES: { id: OutsideScene; label: string }[] = [
  { id: 'garden', label: 'Garden' },
  { id: 'city', label: 'City' },
  { id: 'sea', label: 'Sea' },
  { id: 'hills', label: 'Hills' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
];

/** Walls tool: windows and glass doors, wall panels, the view outside, and what is placed. */
export function WindowsDrawer() {
  const windows = useEditorStore((state) => state.windows);
  const wallPanels = useEditorStore((state) => state.wallPanels);
  const outsideView = useEditorStore((state) => state.outsideView);
  const placing = useEditorStore((state) => state.placing);
  const startPlacing = useEditorStore((state) => state.startPlacing);
  const setOutsideView = useEditorStore((state) => state.setOutsideView);
  const placingWindow = placing?.kind === 'window' ? placing.template : null;
  const placingPanel = placing?.kind === 'panel' ? placing.template : null;

  return (
    <>
      <p className="rounded-lg bg-neutral-100 px-3 py-2 text-xs text-neutral-600">
        {placingWindow
          ? `Click on a wall where the ${windowTemplate(placingWindow).name.toLowerCase()} goes · Esc cancels.`
          : placingPanel
            ? `Click on a wall where the ${wallPanelTemplate(placingPanel).name.toLowerCase()} goes · Esc cancels.`
            : 'Pick a template, then click on a wall (or drag it onto one). Windows cut their opening into the wall.'}
      </p>

      <Section title="Windows and doors" icon={LayoutTemplate}>
        <div className="grid grid-cols-2 gap-2">
          {WINDOW_TEMPLATES.map((template) => (
            <LibraryCard
              key={template.id}
              title={template.name}
              subtitle={`${template.widthM.toFixed(1)} × ${template.heightM.toFixed(1)} m`}
              active={placingWindow === template.id}
              disabled={windows.length >= MAX_WINDOWS}
              onClick={() =>
                startPlacing(
                  placingWindow === template.id ? null : { kind: 'window', template: template.id },
                )
              }
              onDragStart={(event) =>
                setDragPayload(event, { kind: 'window', template: template.id })
              }
            >
              <WindowPicture template={template.id} />
            </LibraryCard>
          ))}
        </div>
      </Section>

      <Section title="Wall panels" icon={BrickWall}>
        <div className="grid grid-cols-2 gap-2">
          {WALL_PANEL_TEMPLATES.map((template) => (
            <LibraryCard
              key={template.id}
              title={template.name}
              subtitle={template.description}
              active={placingPanel === template.id}
              disabled={wallPanels.length >= MAX_WALL_PANELS}
              onClick={() =>
                startPlacing(
                  placingPanel === template.id ? null : { kind: 'panel', template: template.id },
                )
              }
              onDragStart={(event) =>
                setDragPayload(event, { kind: 'panel', template: template.id })
              }
            >
              <PanelPicture template={template.id} />
            </LibraryCard>
          ))}
        </div>
      </Section>

      <Section title="View outside" icon={Mountain}>
        <div className="grid grid-cols-4 gap-1.5">
          <SceneButton
            label="None"
            active={outsideView.scene === 'none'}
            onClick={() => setOutsideView({ scene: 'none' })}
          />
          {SCENES.map((scene) => (
            <SceneButton
              key={scene.id}
              label={scene.label}
              image={`/outside/thumbs/${scene.id}.jpg`}
              active={outsideView.scene === scene.id}
              onClick={() => setOutsideView({ scene: scene.id })}
            />
          ))}
        </div>
        {outsideView.scene !== 'none' && (
          <>
            <Slider
              label="Turn the view"
              value={outsideView.rotationDeg}
              display={`${Math.round(outsideView.rotationDeg)}°`}
              min={0}
              max={360}
              step={5}
              onChange={(rotationDeg) => setOutsideView({ rotationDeg }, 'outside-rotation')}
            />
            <Slider
              label="Brightness"
              value={outsideView.brightness}
              display={`${Math.round(outsideView.brightness * 100)}%`}
              min={0.2}
              max={3}
              step={0.05}
              onChange={(brightness) => setOutsideView({ brightness }, 'outside-brightness')}
            />
            <Tip>Seen through every window, and in photoreal images and videos.</Tip>
          </>
        )}
      </Section>

      {windows.length > 0 && (
        <Section title={`Windows in this room (${windows.length})`} icon={Grid2x2}>
          <ItemList
            items={windows.map((window, index) => ({
              ref: { kind: 'window', id: window.id },
              label: `${index + 1}. ${windowTemplate(window.template).name} · ${window.widthM.toFixed(2)} × ${window.heightM.toFixed(2)} m`,
            }))}
            removeTitle="Remove (the wall closes again)"
          />
        </Section>
      )}
      {wallPanels.length > 0 && (
        <Section title={`Wall panels in this room (${wallPanels.length})`} icon={BrickWall}>
          <ItemList
            items={wallPanels.map((panel, index) => ({
              ref: { kind: 'panel', id: panel.id },
              label: `${index + 1}. ${wallPanelTemplate(panel.template).name} · ${panel.widthM.toFixed(2)} × ${panel.heightM.toFixed(2)} m`,
            }))}
            removeTitle="Remove"
          />
        </Section>
      )}
    </>
  );
}

/** Placed items: click to select, bin to remove. */
function ItemList({
  items,
  removeTitle,
}: {
  items: { ref: ItemRef; label: ReactNode }[];
  removeTitle: string;
}) {
  const selectedItem = useEditorStore((state) => state.selectedItem);
  const selectItem = useEditorStore((state) => state.selectItem);
  const removeItem = useEditorStore((state) => state.removeItem);
  return (
    <ul className="space-y-0.5">
      {items.map(({ ref, label }) => (
        <li key={ref.id} className="group flex items-center gap-1">
          <button
            type="button"
            onClick={() => selectItem(ref)}
            className={cx(
              'min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-xs transition',
              isItem(selectedItem, ref.kind, ref.id)
                ? 'bg-accent-soft text-neutral-900'
                : 'text-neutral-700 hover:bg-neutral-100',
            )}
          >
            {label}
          </button>
          <button
            type="button"
            title={removeTitle}
            onClick={() => removeItem(ref)}
            className="rounded-md p-1 text-neutral-400 opacity-0 transition group-hover:opacity-100 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 size={13} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function SceneButton({
  label,
  image,
  active,
  onClick,
}: {
  label: string;
  image?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'overflow-hidden rounded-lg border text-[10px] font-medium transition',
        active ? 'border-accent ring-1 ring-accent' : 'border-neutral-200 hover:border-neutral-400',
      )}
    >
      <span
        className="block h-9 w-full bg-neutral-200 bg-cover bg-center"
        style={image ? { backgroundImage: `url(${image})` } : undefined}
      />
      <span className="block truncate px-1 py-0.5 text-neutral-700">{label}</span>
    </button>
  );
}

import { useState, type ReactNode } from 'react';
import { Copy, FlipHorizontal2, Maximize, Move, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import {
  type CeilingFeature,
  type PlacedObject,
  type WallPanel,
  type WindowItem,
} from '@dreamstudio/shared';
import { cx } from '../../../components/ui';
import { formatModelSize, ModelThumbnail } from '../../furniture/ModelThumbnail';
import { CEILING_TEMPLATES, withTemplate } from '../ceilings';
import { itemExists, useEditorStore, type ItemRef, type SlotInfo } from '../editorStore';
import { normalizeDeg } from '../furniture';
import { Swatch } from '../Swatch';
import { WALL_PANEL_TEMPLATES, wallPanelTemplate } from '../wallPanels';
import { WINDOW_TEMPLATES, windowTemplate } from '../windows';
import type { CategoryVisibility } from '../../viewer/categories';
import { MillimetreField, Section, Segmented, Slider, Tip, Toggle } from './controls';
import { InspectorFrame } from './InspectorFrame';
import { LightColorPicker, LightInspector } from './LightInspector';
import { PartsInspector } from './PartsInspector';
import { SurfacePicker } from './SurfacePicker';

/** Right side: settings of whatever is selected (parts, furniture, light, ceiling, window). */
export function Inspector({ visibility }: { visibility: CategoryVisibility }) {
  const selectedItem = useEditorStore((state) => state.selectedItem);
  const selectedCount = useEditorStore((state) => state.selected.length);
  const exists = useEditorStore((state) => itemExists(state, state.selectedItem));

  let content: ReactNode = null;
  if (selectedItem && exists) {
    switch (selectedItem.kind) {
      case 'object':
        content = <FurnitureInspector id={selectedItem.id} />;
        break;
      case 'light':
        content = <LightInspectorFor id={selectedItem.id} />;
        break;
      case 'ceiling':
        content = <CeilingInspector id={selectedItem.id} />;
        break;
      case 'window':
        content = <WindowInspector id={selectedItem.id} />;
        break;
      case 'panel':
        content = <PanelInspector id={selectedItem.id} />;
        break;
    }
  } else if (selectedCount > 0) {
    content = <PartsInspector visibility={visibility} />;
  }
  if (!content) return null;

  return (
    <aside className="pointer-events-auto absolute top-3 right-3 bottom-3 z-10 flex w-80 flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white/95 shadow-pop backdrop-blur-md">
      {content}
    </aside>
  );
}

/** The light inspector with move / turn / copy / delete for that kind of light. */
function LightInspectorFor({ id }: { id: string }) {
  const type = useEditorStore(
    (state) => state.lighting.lights.find((light) => light.id === id)?.type,
  );
  return (
    <LightInspector
      id={id}
      actions={
        <ItemActions item={{ kind: 'light', id }} canTurn={type === 'led' || type === 'track'} />
      }
    />
  );
}

const ACTION =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50';

/** Move / turn handle switch, duplicate and delete for a room item. */
function ItemActions({
  item,
  canTurn,
  canDuplicate = true,
}: {
  item: ItemRef;
  canTurn?: boolean;
  canDuplicate?: boolean;
}) {
  const transformMode = useEditorStore((state) => state.transformMode);
  const setTransformMode = useEditorStore((state) => state.setTransformMode);
  const duplicateItem = useEditorStore((state) => state.duplicateItem);
  const removeItem = useEditorStore((state) => state.removeItem);
  return (
    <>
      <button
        type="button"
        title="Move with the arrows (G) — or drag furniture straight across the floor"
        onClick={() => setTransformMode('move')}
        className={cx(
          ACTION,
          transformMode === 'move' && 'border-accent bg-accent-soft text-accent',
        )}
      >
        <Move size={14} /> Move
      </button>
      {canTurn && (
        <button
          type="button"
          title="Turn with the ring (R)"
          onClick={() => setTransformMode('rotate')}
          className={cx(
            ACTION,
            transformMode === 'rotate' && 'border-accent bg-accent-soft text-accent',
          )}
        >
          <RotateCw size={14} /> Turn
        </button>
      )}
      {canDuplicate && (
        <button
          type="button"
          title="Duplicate (Ctrl+D)"
          onClick={() => duplicateItem(item)}
          className={ACTION}
        >
          <Copy size={14} />
        </button>
      )}
      <button
        type="button"
        title="Delete (Del)"
        onClick={() => removeItem(item)}
        className={cx(ACTION, 'ml-auto text-red-600 hover:border-red-200 hover:bg-red-50')}
      >
        <Trash2 size={14} /> Delete
      </button>
    </>
  );
}

/** Shared empty list: a store selector must not return a new array each time (endless re-renders). */
const NO_SLOTS: SlotInfo[] = [];

function FurnitureInspector({ id }: { id: string }) {
  const object = useEditorStore((state) => state.furniture.find((item) => item.id === id))!;
  const model = useEditorStore((state) => state.furnitureLibrary[object.modelId]);
  const slots = useEditorStore((state) => state.modelSlots[object.modelId] ?? NO_SLOTS);
  const floorY = useEditorStore((state) => state.model?.floorY ?? 0);
  const updateObject = useEditorStore((state) => state.updateObject);
  const [openSlot, setOpenSlot] = useState<string | null>(null);
  const update = (patch: Partial<Omit<PlacedObject, 'id'>>, key?: string) =>
    updateObject(object.id, patch, key);
  const [x, y, z] = object.position;
  const scale = object.scale ?? 1;
  const turn = (delta: number) =>
    update({ rotationYDeg: normalizeDeg(object.rotationYDeg + delta) });

  return (
    <InspectorFrame
      title={model?.name ?? 'Model not in the library'}
      subtitle={model ? formatModelSize(model) : undefined}
      picture={model && <ModelThumbnail model={model} size="h-12 w-12 shrink-0" />}
      actions={<ItemActions item={{ kind: 'object', id }} canTurn />}
    >
      <Section title="Place">
        <div className="flex items-center gap-1.5">
          <button type="button" className={ACTION} onClick={() => turn(-90)} title="Turn left">
            <RotateCcw size={14} /> 90°
          </button>
          <button type="button" className={ACTION} onClick={() => turn(90)} title="Turn right">
            <RotateCw size={14} /> 90°
          </button>
          <label className="ml-auto flex items-center gap-1 text-xs text-neutral-600">
            <input
              type="number"
              step={15}
              value={Math.round(object.rotationYDeg)}
              onChange={(event) =>
                update(
                  { rotationYDeg: normalizeDeg(Number(event.target.value) || 0) },
                  `turn-${id}`,
                )
              }
              className="h-8 w-16 rounded-lg border border-neutral-300 bg-white px-2 text-xs"
            />
            °
          </label>
        </div>
        <MillimetreField
          label="Height above the floor"
          metres={y - floorY}
          min={-1}
          max={4}
          onChange={(height) => update({ position: [x, floorY + height, z] }, `height-${id}`)}
        />
        <Tip>
          Drag the piece over the floor, or use the arrows: red and blue move it, green lifts it.
        </Tip>
      </Section>

      <Section title="Size">
        <Slider
          label="Size"
          value={scale}
          display={`${Math.round(scale * 100)}%`}
          min={0.25}
          max={3}
          step={0.05}
          onChange={(value) => update({ scale: value === 1 ? undefined : value }, `scale-${id}`)}
        />
        {model?.sizeMm && scale !== 1 && (
          <p className="text-xs text-neutral-500">
            Now {model.sizeMm.map((value) => Math.round(value * scale)).join(' × ')} mm
          </p>
        )}
      </Section>

      {slots.length > 0 && (
        <Section title="Materials">
          <ul className="space-y-1">
            {slots.map((slot) => {
              const surface = object.materials?.[slot.name];
              const open = openSlot === slot.name;
              return (
                <li key={slot.name} className="rounded-lg border border-neutral-200">
                  <button
                    type="button"
                    onClick={() => setOpenSlot(open ? null : slot.name)}
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs"
                  >
                    <Swatch
                      color={surface?.type === 'color' ? surface.color : slot.color}
                      image={surface ? null : slot.previewUrl}
                      size="h-6 w-6"
                    />
                    <span className="min-w-0 flex-1 truncate text-neutral-800">{slot.name}</span>
                    {surface && <span className="text-[10px] text-accent">changed</span>}
                  </button>
                  {open && (
                    <div className="space-y-2 border-t border-neutral-200 p-2">
                      <SurfacePicker
                        value={surface}
                        onChange={(next) =>
                          update({ materials: { ...object.materials, [slot.name]: next } })
                        }
                      />
                      {surface && (
                        <button
                          type="button"
                          onClick={() => {
                            const rest = { ...object.materials };
                            delete rest[slot.name];
                            update({ materials: Object.keys(rest).length ? rest : undefined });
                          }}
                          className="text-xs text-neutral-500 underline"
                        >
                          Back to the model’s own material
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </InspectorFrame>
  );
}

function CeilingInspector({ id }: { id: string }) {
  const ceiling = useEditorStore((state) => state.ceilings.find((item) => item.id === id))!;
  const model = useEditorStore((state) => state.model);
  const updateCeiling = useEditorStore((state) => state.updateCeiling);
  const update = (patch: Partial<Omit<CeilingFeature, 'id'>>, key?: string) =>
    updateCeiling(id, patch, key);
  const template = CEILING_TEMPLATES.find((item) => item.id === ceiling.template)!;
  const hasCove = ceiling.template === 'border' || ceiling.template === 'tray';

  return (
    <InspectorFrame
      title={template.name}
      subtitle={`${ceiling.widthM.toFixed(2)} × ${ceiling.depthM.toFixed(2)} m · ${Math.round(ceiling.dropM * 1000)} mm drop`}
      actions={<ItemActions item={{ kind: 'ceiling', id }} canTurn />}
    >
      <Section title="Template">
        <Segmented
          value={ceiling.template}
          options={CEILING_TEMPLATES.map((item) => ({
            id: item.id,
            label: item.name.split(' ')[0]!,
          }))}
          onChange={(next) => update(withTemplate(ceiling, next))}
        />
      </Section>
      <Section
        title="Size"
        action={
          model && (
            <button
              type="button"
              title="Cover the whole room"
              onClick={() => {
                const min = model.interiorMin ?? model.roomMin;
                const max = model.interiorMax ?? model.roomMax;
                update({
                  center: [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2],
                  widthM: Math.max(0.5, max[0] - min[0] - 0.004),
                  depthM: Math.max(0.5, max[2] - min[2] - 0.004),
                  rotationYDeg: 0,
                });
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-accent"
            >
              <Maximize size={12} /> Fit to room
            </button>
          )
        }
      >
        <div className="grid grid-cols-2 gap-2">
          <MillimetreField
            label="Width"
            metres={ceiling.widthM}
            min={0.2}
            max={30}
            onChange={(widthM) => update({ widthM }, `ceiling-${id}-w`)}
          />
          <MillimetreField
            label="Depth"
            metres={ceiling.depthM}
            min={0.2}
            max={30}
            onChange={(depthM) => update({ depthM }, `ceiling-${id}-d`)}
          />
          <MillimetreField
            label="Drop below ceiling"
            metres={ceiling.dropM}
            min={0.03}
            max={1.5}
            onChange={(dropM) => update({ dropM }, `ceiling-${id}-drop`)}
          />
          {ceiling.template !== 'flat' && (
            <MillimetreField
              label={ceiling.template === 'slats' ? 'Slat width' : 'Border width'}
              metres={ceiling.borderM}
              min={0.02}
              max={5}
              step={ceiling.template === 'slats' ? 5 : 10}
              onChange={(borderM) => update({ borderM }, `ceiling-${id}-border`)}
            />
          )}
          {ceiling.template === 'slats' && (
            <MillimetreField
              label="Gap"
              metres={ceiling.gapM}
              min={0.01}
              max={1}
              step={5}
              onChange={(gapM) => update({ gapM }, `ceiling-${id}-gap`)}
            />
          )}
        </div>
      </Section>
      <Section title="Finish">
        <SurfacePicker value={ceiling.surface} onChange={(surface) => update({ surface })} />
      </Section>
      {hasCove && (
        <Section title="Cove light">
          <Toggle
            label="Hidden LED light"
            checked={ceiling.coveLight.enabled}
            onChange={(enabled) => update({ coveLight: { ...ceiling.coveLight, enabled } })}
          />
          {ceiling.coveLight.enabled && (
            <>
              <Slider
                label="Brightness"
                value={ceiling.coveLight.lumensPerM}
                display={`${Math.round(ceiling.coveLight.lumensPerM)} lm/m`}
                min={100}
                max={2000}
                step={50}
                onChange={(lumensPerM) =>
                  update({ coveLight: { ...ceiling.coveLight, lumensPerM } }, `ceiling-${id}-cove`)
                }
              />
              <LightColorPicker
                temperatureK={ceiling.coveLight.temperatureK}
                color={ceiling.coveLight.color}
                allowColor
                coalesceKey={`ceiling-${id}-cove`}
                onChange={(patch, coalesceKey) => {
                  const next = { ...ceiling.coveLight, ...patch };
                  if (patch.color === undefined && 'color' in patch) delete next.color;
                  update({ coveLight: next }, coalesceKey);
                }}
              />
              <Tip>All cove lights share the "Cove lights" switch in Lighting.</Tip>
            </>
          )}
        </Section>
      )}
    </InspectorFrame>
  );
}

function WindowInspector({ id }: { id: string }) {
  const window = useEditorStore((state) => state.windows.find((item) => item.id === id))!;
  const floorY = useEditorStore((state) => state.model?.floorY ?? 0);
  const updateWindow = useEditorStore((state) => state.updateWindow);
  const update = (patch: Partial<Omit<WindowItem, 'id'>>, key?: string) =>
    updateWindow(id, patch, key);
  const sill = window.position[1] - window.heightM / 2 - floorY;
  const setSill = (value: number, height = window.heightM, key?: string) =>
    update(
      {
        heightM: height,
        position: [window.position[0], floorY + value + height / 2, window.position[2]],
      },
      key,
    );

  return (
    <InspectorFrame
      title={windowTemplate(window.template).name}
      subtitle={`${window.widthM.toFixed(2)} × ${window.heightM.toFixed(2)} m`}
      actions={<ItemActions item={{ kind: 'window', id }} />}
    >
      <Section title="Template">
        <Segmented
          value={window.template}
          options={WINDOW_TEMPLATES.map((item) => ({
            id: item.id,
            label: item.name.split(' ')[0]!,
          }))}
          onChange={(template) => {
            const spec = windowTemplate(template);
            update({ template, panes: spec.panes });
          }}
        />
      </Section>
      <Section title="Size">
        <div className="grid grid-cols-2 gap-2">
          <MillimetreField
            label="Width"
            metres={window.widthM}
            min={0.3}
            max={8}
            onChange={(widthM) => update({ widthM }, `window-${id}-w`)}
          />
          <MillimetreField
            label="Height"
            metres={window.heightM}
            min={0.3}
            max={4}
            onChange={(heightM) => setSill(sill, heightM, `window-${id}-h`)}
          />
          <MillimetreField
            label="Above the floor"
            metres={sill}
            min={0}
            max={3}
            onChange={(value) => setSill(value, window.heightM, `window-${id}-sill`)}
          />
          <label className="block">
            <span className="text-[11px] text-neutral-500">Panes</span>
            <input
              type="number"
              min={1}
              max={8}
              value={window.panes}
              onChange={(event) =>
                update({
                  panes: Math.min(8, Math.max(1, Math.round(Number(event.target.value) || 1))),
                })
              }
              className="mt-1 h-8 w-full rounded-lg border border-neutral-300 bg-white px-2 text-xs"
            />
          </label>
        </div>
        <Tip>Slide it along the wall with the red arrow, up and down with the green one.</Tip>
        <button
          type="button"
          onClick={() => update({ rotationYDeg: normalizeDeg(window.rotationYDeg + 180) })}
          className={ACTION}
          title="If the window sill is on the wrong side"
        >
          <FlipHorizontal2 size={14} /> Turn around
        </button>
      </Section>
      <Section title="Frame">
        <SurfacePicker value={window.frame} onChange={(frame) => update({ frame })} />
      </Section>
    </InspectorFrame>
  );
}

function PanelInspector({ id }: { id: string }) {
  const panel = useEditorStore((state) => state.wallPanels.find((item) => item.id === id))!;
  const floorY = useEditorStore((state) => state.model?.floorY ?? 0);
  const updateWallPanel = useEditorStore((state) => state.updateWallPanel);
  const update = (patch: Partial<Omit<WallPanel, 'id'>>, key?: string) =>
    updateWallPanel(id, patch, key);
  const bottom = panel.position[1] - panel.heightM / 2 - floorY;
  const place = (bottomM: number, heightM: number, key?: string) =>
    update(
      { heightM, position: [panel.position[0], floorY + bottomM + heightM / 2, panel.position[2]] },
      key,
    );

  return (
    <InspectorFrame
      title={wallPanelTemplate(panel.template).name}
      subtitle={`${panel.widthM.toFixed(2)} × ${panel.heightM.toFixed(2)} m`}
      actions={<ItemActions item={{ kind: 'panel', id }} />}
    >
      <Section title="Template">
        <Segmented
          value={panel.template}
          options={WALL_PANEL_TEMPLATES.map((item) => ({
            id: item.id,
            label: item.name.split(' ')[0]!,
          }))}
          onChange={(template) => update({ template })}
        />
      </Section>
      <Section title="Size">
        <div className="grid grid-cols-2 gap-2">
          <MillimetreField
            label="Width"
            metres={panel.widthM}
            min={0.1}
            max={20}
            onChange={(widthM) => update({ widthM }, `panel-${id}-w`)}
          />
          <MillimetreField
            label="Height"
            metres={panel.heightM}
            min={0.1}
            max={6}
            onChange={(heightM) => place(bottom, heightM, `panel-${id}-h`)}
          />
          <MillimetreField
            label="Above the floor"
            metres={bottom}
            min={0}
            max={5}
            onChange={(value) => place(value, panel.heightM, `panel-${id}-bottom`)}
          />
        </div>
        <Tip>
          Slide it along the wall with the red arrow, up and down with the green one. Copy it
          (Ctrl+D) to cover a long wall.
        </Tip>
      </Section>
      <Section title="Finish">
        <SurfacePicker value={panel.surface} onChange={(surface) => update({ surface })} />
      </Section>
    </InspectorFrame>
  );
}

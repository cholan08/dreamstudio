import type { ReactNode } from 'react';
import { Power } from 'lucide-react';
import type { SceneLight } from '@dreamstudio/shared';
import { cx } from '../../../components/ui';
import { useEditorStore } from '../editorStore';
import { temperatureLabel } from '../lighting';
import {
  groupLabel,
  LED_COLORS,
  lightGroupOf,
  lightName,
  switchLevel,
  WHITE_PRESETS,
} from '../lightGroups';
import { shadeHeight } from '../lightFixtures';
import { MillimetreField, Section, Segmented, Slider, Tip } from './controls';
import { InspectorFrame } from './InspectorFrame';

const SHADE_COLORS: { name: string; color: string }[] = [
  { name: 'Black', color: '#1f1f1f' },
  { name: 'White', color: '#f4f4f2' },
  { name: 'Brass', color: '#b08d57' },
  { name: 'Copper', color: '#b4653a' },
  { name: 'Sage', color: '#8fa38a' },
  { name: 'Linen', color: '#efe6d6' },
];

/** Colour swatches: picks one, shows the current. */
function Swatches({
  colors,
  value,
  onPick,
}: {
  colors: { name: string; color: string }[];
  value: string | undefined;
  onPick: (color: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {colors.map((item) => (
        <button
          key={item.color}
          type="button"
          title={item.name}
          onClick={() => onPick(item.color)}
          className={cx(
            'h-7 w-7 rounded-full border border-neutral-300 transition',
            value?.toLowerCase() === item.color
              ? 'ring-2 ring-accent ring-offset-2 ring-offset-white'
              : 'hover:scale-110',
          )}
          style={{ background: item.color }}
        />
      ))}
      <input
        type="color"
        value={value ?? '#ffffff'}
        onChange={(event) => onPick(event.target.value)}
        title="Any colour"
        className="h-7 w-9 cursor-pointer rounded border border-neutral-300"
      />
    </div>
  );
}

/**
 * White light: Warm / Neutral / Cool and a temperature slider. Coloured LEDs (strips, cove
 * lights) can also pick a colour.
 */
export function LightColorPicker({
  temperatureK,
  color,
  allowColor,
  onChange,
  coalesceKey,
}: {
  temperatureK: number;
  color?: string;
  allowColor: boolean;
  onChange: (
    patch: { temperatureK?: number; color?: string | undefined },
    coalesceKey?: string,
  ) => void;
  coalesceKey: string;
}) {
  const white = !color;
  return (
    <div className="space-y-2.5">
      {allowColor && (
        <Segmented
          value={white ? 'white' : 'color'}
          options={[
            { id: 'white', label: 'White' },
            { id: 'color', label: 'Colour LED' },
          ]}
          onChange={(mode) =>
            onChange(
              mode === 'white' ? { color: undefined } : { color: color ?? LED_COLORS[5]!.color },
            )
          }
        />
      )}
      {white ? (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {WHITE_PRESETS.map((preset) => (
              <button
                key={preset.kelvin}
                type="button"
                onClick={() => onChange({ temperatureK: preset.kelvin })}
                className={cx(
                  'rounded-lg border px-2 py-1.5 text-xs font-medium transition',
                  Math.abs(temperatureK - preset.kelvin) < 150
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-neutral-200 text-neutral-700 hover:border-neutral-400',
                )}
              >
                {preset.label}
                <span className="block text-[10px] font-normal text-neutral-500">
                  {preset.kelvin} K
                </span>
              </button>
            ))}
          </div>
          <Slider
            label="Colour temperature"
            value={temperatureK}
            display={`${temperatureK} K · ${temperatureLabel(temperatureK)}`}
            min={2200}
            max={6500}
            step={100}
            onChange={(value) => onChange({ temperatureK: value }, `${coalesceKey}-temperature`)}
          />
        </>
      ) : (
        <Swatches
          colors={LED_COLORS}
          value={color}
          onPick={(value) => onChange({ color: value })}
        />
      )}
    </div>
  );
}

/** Settings of the selected light: the fixture, brightness, colour, its switch, position. */
export function LightInspector({ id, actions }: { id: string; actions: ReactNode }) {
  const light = useEditorStore((state) => state.lighting.lights.find((item) => item.id === id))!;
  const floorY = useEditorStore((state) => state.model?.floorY ?? 0);
  const group = lightGroupOf(light);
  const level = useEditorStore((state) => switchLevel(state.lighting, group));
  const switchState = useEditorStore((state) => state.lighting.switches?.[group]);
  const updateLight = useEditorStore((state) => state.updateLight);
  const setSwitch = useEditorStore((state) => state.setSwitch);
  const key = (field: string) => `light-${id}-${field}`;
  const change = (patch: Partial<SceneLight>, field?: string) =>
    updateLight(id, patch as Partial<SceneLight>, field ? key(field) : undefined);
  const [x, y, z] = light.position;

  return (
    <InspectorFrame
      title={lightName(light)}
      subtitle={`${groupLabel(group)} · ${level > 0 ? `on${level < 1 ? ` ${Math.round(level * 100)}%` : ''}` : 'switched off'}`}
      actions={actions}
    >
      <Section title="Fixture">
        {light.type === 'ceiling' && (
          <>
            <Segmented
              value={light.style ?? 'round'}
              options={[
                { id: 'round', label: 'Round' },
                { id: 'square', label: 'Square' },
                { id: 'surface', label: 'Surface' },
              ]}
              onChange={(style) => change({ style })}
            />
            <Slider
              label="Beam angle"
              value={light.beamAngleDeg}
              display={`${Math.round(light.beamAngleDeg)}°`}
              min={15}
              max={120}
              step={5}
              onChange={(beamAngleDeg) => change({ beamAngleDeg }, 'beam')}
            />
          </>
        )}
        {light.type === 'track' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <MillimetreField
                label="Rail length"
                metres={light.lengthM}
                min={0.3}
                max={6}
                onChange={(lengthM) => change({ lengthM }, 'length')}
              />
              <label className="block">
                <span className="text-[11px] text-neutral-500">Spots</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={light.spots}
                  onChange={(event) =>
                    change({
                      spots: Math.min(8, Math.max(1, Math.round(Number(event.target.value) || 1))),
                    })
                  }
                  className="mt-1 h-8 w-full rounded-lg border border-neutral-300 bg-white px-2 text-xs"
                />
              </label>
            </div>
            <Slider
              label="Aim (lean)"
              value={light.tiltDeg}
              display={`${Math.round(light.tiltDeg)}°`}
              min={0}
              max={70}
              step={5}
              onChange={(tiltDeg) => change({ tiltDeg }, 'tilt')}
            />
            <Slider
              label="Beam angle"
              value={light.beamAngleDeg}
              display={`${Math.round(light.beamAngleDeg)}°`}
              min={15}
              max={90}
              step={5}
              onChange={(beamAngleDeg) => change({ beamAngleDeg }, 'beam')}
            />
            <Tip>Turn it with the ring (R) to aim the spots.</Tip>
          </>
        )}
        {light.type === 'pendant' && (
          <>
            <Segmented
              value={light.style}
              options={[
                { id: 'dome', label: 'Dome' },
                { id: 'globe', label: 'Globe' },
                { id: 'cone', label: 'Cone' },
                { id: 'drum', label: 'Drum' },
              ]}
              onChange={(style) => {
                // Keep the shade's bottom where it was.
                const bottom = y - shadeHeight(light);
                change({
                  style,
                  position: [x, bottom + shadeHeight({ style, sizeM: light.sizeM }), z],
                });
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <MillimetreField
                label="Shade size"
                metres={light.sizeM}
                min={0.1}
                max={1.5}
                onChange={(sizeM) => {
                  const bottom = y - shadeHeight(light);
                  change(
                    {
                      sizeM,
                      position: [x, bottom + shadeHeight({ style: light.style, sizeM }), z],
                    },
                    'size',
                  );
                }}
              />
              <MillimetreField
                label="Bottom above floor"
                metres={y - shadeHeight(light) - floorY}
                min={0.3}
                max={4}
                onChange={(bottom) =>
                  change({ position: [x, floorY + bottom + shadeHeight(light), z] }, 'height')
                }
              />
            </div>
            <p className="text-[11px] text-neutral-500">Shade colour</p>
            <Swatches
              colors={SHADE_COLORS}
              value={light.shade}
              onPick={(shade) => change({ shade })}
            />
          </>
        )}
        {light.type === 'wall' && (
          <>
            <Segmented
              value={light.style}
              options={[
                { id: 'updown', label: 'Up and down' },
                { id: 'sconce', label: 'Glowing sconce' },
              ]}
              onChange={(style) => change({ style })}
            />
            <MillimetreField
              label="Height above floor"
              metres={y - floorY}
              min={0.3}
              max={4}
              onChange={(height) => change({ position: [x, floorY + height, z] }, 'height')}
            />
          </>
        )}
        {light.type === 'lamp' && (
          <>
            <Segmented
              value={light.style}
              options={[
                { id: 'floor', label: 'Floor lamp' },
                { id: 'table', label: 'Table lamp' },
              ]}
              onChange={(style) => change({ style })}
            />
            <p className="text-[11px] text-neutral-500">Shade colour</p>
            <Swatches
              colors={SHADE_COLORS}
              value={light.shade}
              onPick={(shade) => change({ shade })}
            />
          </>
        )}
        {light.type === 'led' && (
          <>
            <Segmented
              value={light.kind ?? 'under'}
              options={[
                { id: 'under', label: 'Under' },
                { id: 'top', label: 'Above' },
                { id: 'inside', label: 'Inside' },
                { id: 'toe', label: 'Toe-kick' },
              ]}
              onChange={(kind) => change({ kind })}
            />
            <MillimetreField
              label="Length"
              metres={light.lengthM}
              min={0.05}
              max={20}
              onChange={(lengthM) => change({ lengthM }, 'length')}
            />
            <Slider
              label="Turn"
              value={light.rotationYDeg}
              display={`${Math.round(light.rotationYDeg)}°`}
              min={0}
              max={180}
              step={5}
              onChange={(rotationYDeg) => change({ rotationYDeg }, 'rotation')}
            />
          </>
        )}
      </Section>

      <Section title="Brightness">
        {light.type === 'led' ? (
          <Slider
            label="Brightness"
            value={light.lumensPerM}
            display={`${Math.round(light.lumensPerM)} lm/m`}
            min={50}
            max={2000}
            step={50}
            onChange={(lumensPerM) => change({ lumensPerM }, 'lumens')}
          />
        ) : (
          <Slider
            label={light.type === 'track' ? 'Brightness per spot' : 'Brightness'}
            value={light.lumens}
            display={`${Math.round(light.lumens)} lm`}
            min={100}
            max={light.type === 'lamp' || light.type === 'pendant' ? 3000 : 2500}
            step={50}
            onChange={(lumens) => change({ lumens }, 'lumens')}
          />
        )}
        <div className="flex items-center justify-between rounded-lg bg-neutral-100 px-2.5 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-neutral-700">
            <Power size={13} /> {groupLabel(group)} switch
          </span>
          <button
            type="button"
            onClick={() => setSwitch(group, { on: !(switchState?.on ?? true) })}
            className={cx(
              'rounded-md px-2 py-0.5 font-medium',
              level > 0 ? 'bg-accent text-accent-fg' : 'bg-neutral-300 text-neutral-800',
            )}
          >
            {level > 0 ? 'On' : 'Off'}
          </button>
        </div>
      </Section>

      <Section title="Colour">
        <LightColorPicker
          temperatureK={light.temperatureK}
          color={light.type === 'led' ? light.color : undefined}
          allowColor={light.type === 'led'}
          coalesceKey={key('colour')}
          onChange={(patch, coalesceKey) =>
            updateLight(id, patch as Partial<SceneLight>, coalesceKey)
          }
        />
      </Section>

      <Section title="Position">
        <div className="grid grid-cols-3 gap-2">
          {(['X', 'Height', 'Z'] as const).map((label, axis) => (
            <MillimetreField
              key={label}
              label={label}
              metres={light.position[axis]}
              min={-100}
              max={100}
              onChange={(value) => {
                const position: [number, number, number] = [...light.position];
                position[axis] = value;
                change({ position }, `position-${axis}`);
              }}
            />
          ))}
        </div>
        <Tip>Or drag the arrows in the 3D view.</Tip>
      </Section>
    </InspectorFrame>
  );
}

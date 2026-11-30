import type { ReactNode } from 'react';
import {
  environmentPresetSchema,
  MAX_LIGHTS,
  type CeilingLight,
  type LedStrip,
  type SceneLight,
} from '@dreamstudio/shared';
import { useEditorStore } from './editorStore';
import {
  ceilingGrid,
  ENVIRONMENT_PRESETS,
  formatHour,
  ledUnderPart,
  makeCeilingLight,
  temperatureLabel,
} from './lighting';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium text-neutral-500">{title}</h3>
      {children}
    </section>
  );
}

interface SliderProps {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

function Slider({ label, value, display, min, max, step, onChange }: SliderProps) {
  return (
    <label className="block">
      <span className="flex justify-between text-xs text-neutral-700">
        <span>{label}</span>
        <span className="text-neutral-500">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full"
      />
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-neutral-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

const button =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50';

const compass = (degrees: number) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8];

const lightLabel = (light: SceneLight, index: number) =>
  light.type === 'ceiling'
    ? `Ceiling light ${index + 1}`
    : `LED strip ${index + 1} · ${light.lengthM.toFixed(2)} m`;

/** Right-hand panel: environment, sun, shadows, exposure, ceiling lights and LED strips. */
export function LightingPanel() {
  const lighting = useEditorStore((state) => state.lighting);
  const model = useEditorStore((state) => state.model);
  const selectedParts = useEditorStore((state) => state.selected);
  const selectedLightId = useEditorStore((state) => state.selectedLightId);
  const updateLighting = useEditorStore((state) => state.updateLighting);
  const addLights = useEditorStore((state) => state.addLights);
  const updateLight = useEditorStore((state) => state.updateLight);
  const removeLight = useEditorStore((state) => state.removeLight);
  const selectLight = useEditorStore((state) => state.selectLight);
  const setPanel = useEditorStore((state) => state.setPanel);

  const { environment, sun } = lighting;
  const room = model;
  const roomFull = lighting.lights.length >= MAX_LIGHTS;
  const selectedLight = lighting.lights.find((light) => light.id === selectedLightId);
  const partsForLed = selectedParts
    .map((key) => model?.parts[key])
    .filter((part) => part && part.sizeMm.some((size) => size > 0));

  const setSun = (patch: Partial<typeof sun>, key: string) =>
    updateLighting((current) => ({ ...current, sun: { ...current.sun, ...patch } }), key);

  return (
    <aside className="flex w-80 shrink-0 flex-col gap-6 overflow-y-auto border-l border-neutral-200 bg-white p-5">
      <div className="flex items-start justify-between">
        <h2 className="text-sm font-semibold text-neutral-900">Lighting</h2>
        <button
          type="button"
          onClick={() => setPanel('parts')}
          title="Close"
          className="rounded px-1.5 text-lg leading-none text-neutral-400 hover:text-neutral-900"
        >
          ×
        </button>
      </div>

      <Section title="Environment">
        <div className="grid grid-cols-4 gap-1 rounded-md bg-neutral-100 p-0.5">
          {environmentPresetSchema.options.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() =>
                updateLighting((current) => ({
                  ...current,
                  environment: { ...current.environment, preset },
                }))
              }
              className={`rounded px-1 py-1 text-xs ${
                environment.preset === preset
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600'
              }`}
            >
              {ENVIRONMENT_PRESETS[preset].label}
            </button>
          ))}
        </div>
        <Slider
          label="Brightness"
          value={environment.intensity}
          display={`${Math.round(environment.intensity * 100)}%`}
          min={0}
          max={2}
          step={0.05}
          onChange={(intensity) =>
            updateLighting(
              (current) => ({ ...current, environment: { ...current.environment, intensity } }),
              'environment-intensity',
            )
          }
        />
      </Section>

      <Section title="Sun">
        <Toggle
          label="Sunlight"
          checked={sun.enabled}
          onChange={(enabled) => setSun({ enabled }, 'sun-enabled')}
        />
        {sun.enabled && (
          <>
            <Slider
              label="Time of day"
              value={sun.hour}
              display={formatHour(sun.hour)}
              min={5}
              max={21}
              step={0.25}
              onChange={(hour) => setSun({ hour }, 'sun-hour')}
            />
            <Slider
              label="Comes from"
              value={sun.azimuthDeg}
              display={`${compass(sun.azimuthDeg)} · ${Math.round(sun.azimuthDeg)}°`}
              min={0}
              max={360}
              step={5}
              onChange={(azimuthDeg) => setSun({ azimuthDeg }, 'sun-azimuth')}
            />
            <Slider
              label="Strength"
              value={sun.intensity}
              display={sun.intensity.toFixed(1)}
              min={0}
              max={5}
              step={0.1}
              onChange={(intensity) => setSun({ intensity }, 'sun-intensity')}
            />
          </>
        )}
        <Toggle
          label="Shadows"
          checked={lighting.shadows}
          onChange={(shadows) => updateLighting((current) => ({ ...current, shadows }))}
        />
      </Section>

      <Section title="Camera">
        <Slider
          label="Exposure"
          value={lighting.exposure}
          display={lighting.exposure.toFixed(2)}
          min={0.3}
          max={2.5}
          step={0.05}
          onChange={(exposure) =>
            updateLighting((current) => ({ ...current, exposure }), 'exposure')
          }
        />
      </Section>

      <Section title={`Lights (${lighting.lights.length})`}>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={button}
            disabled={!room || roomFull}
            onClick={() => {
              if (!room) return;
              const x = (room.roomMin[0] + room.roomMax[0]) / 2;
              const z = (room.roomMin[2] + room.roomMax[2]) / 2;
              addLights([makeCeilingLight([x, room.ceilingY - 0.02, z])]);
            }}
          >
            Add ceiling light
          </button>
          <button
            type="button"
            className={button}
            disabled={!room || roomFull}
            onClick={() =>
              room && addLights(ceilingGrid(room.roomMin, room.roomMax, room.ceilingY - 0.02))
            }
          >
            Add lights across the ceiling
          </button>
          <button
            type="button"
            className={button}
            disabled={partsForLed.length === 0 || roomFull}
            title="Select wall cabinets first (click, Shift+click for more)"
            onClick={() => addLights(partsForLed.map((part) => ledUnderPart(part!)))}
          >
            Add LED strip under{' '}
            {partsForLed.length > 1 ? `${partsForLed.length} selected parts` : 'selected part'}
          </button>
        </div>
        {partsForLed.length === 0 && (
          <p className="text-xs text-neutral-500">
            For LED strips: click a wall cabinet (Shift+click for more), then “Add LED strip”.
          </p>
        )}

        {lighting.lights.length > 0 && (
          <ul className="space-y-1">
            {lighting.lights.map((light, index) => (
              <li key={light.id}>
                <button
                  type="button"
                  onClick={() => selectLight(light.id === selectedLightId ? null : light.id)}
                  className={`w-full rounded-md px-2 py-1.5 text-left text-xs ${
                    light.id === selectedLightId
                      ? 'bg-accent text-accent-fg'
                      : 'hover:bg-neutral-100'
                  }`}
                >
                  {lightLabel(light, index)}
                </button>
              </li>
            ))}
          </ul>
        )}
        {lighting.lights.length > 1 && (
          <button
            type="button"
            onClick={() => updateLighting((current) => ({ ...current, lights: [] }))}
            className="text-xs text-neutral-500 underline hover:text-neutral-900"
          >
            Remove all lights
          </button>
        )}
      </Section>

      {selectedLight && (
        <LightEditor
          key={selectedLight.id}
          light={selectedLight}
          onChange={(patch, key) => updateLight(selectedLight.id, patch, key)}
          onRemove={() => removeLight(selectedLight.id)}
        />
      )}
    </aside>
  );
}

interface LightEditorProps {
  light: SceneLight;
  onChange: (patch: Partial<SceneLight>, coalesceKey: string) => void;
  onRemove: () => void;
}

/** Settings of the selected light. Drag its arrows in the 3D view to move it (Orbit mode). */
function LightEditor({ light, onChange, onRemove }: LightEditorProps) {
  const key = (field: string) => `light-${light.id}-${field}`;
  const setPosition = (axis: 0 | 1 | 2, value: number) => {
    const position: [number, number, number] = [...light.position];
    position[axis] = value;
    onChange({ position } as Partial<SceneLight>, key(`position-${axis}`));
  };

  return (
    <Section title={light.type === 'ceiling' ? 'Selected ceiling light' : 'Selected LED strip'}>
      {light.type === 'ceiling' ? (
        <>
          <Slider
            label="Brightness"
            value={light.lumens}
            display={`${Math.round(light.lumens)} lm`}
            min={100}
            max={3000}
            step={50}
            onChange={(lumens) => onChange({ lumens } as Partial<CeilingLight>, key('lumens'))}
          />
          <Slider
            label="Beam angle"
            value={light.beamAngleDeg}
            display={`${Math.round(light.beamAngleDeg)}°`}
            min={15}
            max={120}
            step={5}
            onChange={(beamAngleDeg) =>
              onChange({ beamAngleDeg } as Partial<CeilingLight>, key('beam'))
            }
          />
        </>
      ) : (
        <>
          <Slider
            label="Brightness"
            value={light.lumensPerM}
            display={`${Math.round(light.lumensPerM)} lm/m`}
            min={100}
            max={2000}
            step={50}
            onChange={(lumensPerM) => onChange({ lumensPerM } as Partial<LedStrip>, key('lumens'))}
          />
          <Slider
            label="Length"
            value={light.lengthM}
            display={`${light.lengthM.toFixed(2)} m`}
            min={0.1}
            max={6}
            step={0.05}
            onChange={(lengthM) => onChange({ lengthM } as Partial<LedStrip>, key('length'))}
          />
          <Slider
            label="Turn"
            value={light.rotationYDeg}
            display={`${Math.round(light.rotationYDeg)}°`}
            min={0}
            max={180}
            step={5}
            onChange={(rotationYDeg) =>
              onChange({ rotationYDeg } as Partial<LedStrip>, key('rotation'))
            }
          />
        </>
      )}
      <Slider
        label="Colour temperature"
        value={light.temperatureK}
        display={`${light.temperatureK} K · ${temperatureLabel(light.temperatureK)}`}
        min={2200}
        max={6500}
        step={100}
        onChange={(temperatureK) => onChange({ temperatureK }, key('temperature'))}
      />
      <div className="grid grid-cols-3 gap-2">
        {(['X', 'Height', 'Z'] as const).map((label, axis) => (
          <label key={label} className="block">
            <span className="text-xs text-neutral-700">{label} (m)</span>
            <input
              type="number"
              step={0.05}
              value={Number(light.position[axis].toFixed(3))}
              onChange={(event) => setPosition(axis as 0 | 1 | 2, Number(event.target.value))}
              className="mt-1 h-8 w-full rounded-lg border border-neutral-300 bg-white px-2 text-xs shadow-sm focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent-soft"
            />
          </label>
        ))}
      </div>
      <p className="text-xs text-neutral-500">Or drag the arrows in the 3D view (Orbit mode).</p>
      <button
        type="button"
        onClick={onRemove}
        className="self-start text-xs text-red-600 underline"
      >
        Delete light
      </button>
    </Section>
  );
}

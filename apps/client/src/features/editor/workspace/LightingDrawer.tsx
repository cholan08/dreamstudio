import {
  Camera,
  Lamp,
  Lightbulb,
  Palette,
  Power,
  Sparkles,
  Sun,
  Trash2,
  Trees,
  WandSparkles,
} from 'lucide-react';
import { environmentPresetSchema, MAX_LIGHTS } from '@dreamstudio/shared';
import { cx } from '../../../components/ui';
import {
  autoLighting,
  cabinetStrips,
  unitsOfParts,
  unitsOfType,
  type CabinetLightKind,
} from '../cabinetLighting';
import { setDragPayload } from '../dragPayload';
import { isItem, useEditorStore, type PartInfo } from '../editorStore';
import { ENVIRONMENT_PRESETS, formatHour, ledUnderPart } from '../lighting';
import { groupLabel, lightGroupOf, lightName } from '../lightGroups';
import { LIGHT_TEMPLATES } from '../lightFixtures';
import { LibraryCard, Section, Segmented, Slider, Tip, Toggle } from './controls';
import { LightSwitches, MoodButtons } from './LightSwitches';
import { LightPicture } from './TemplatePictures';

const compass = (degrees: number) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8];

const BUTTON =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * Lighting tool: moods, switches, fixtures to place, cabinet lighting in one click, the sun and
 * sky. A selected light's settings show on the right.
 */
export function LightingDrawer() {
  const lighting = useEditorStore((state) => state.lighting);
  const model = useEditorStore((state) => state.model);
  const selectedParts = useEditorStore((state) => state.selected);
  const selectedItem = useEditorStore((state) => state.selectedItem);
  const placing = useEditorStore((state) => state.placing);
  const ceilings = useEditorStore((state) => state.ceilings);
  const updateLighting = useEditorStore((state) => state.updateLighting);
  const addLights = useEditorStore((state) => state.addLights);
  const replaceLights = useEditorStore((state) => state.replaceLights);
  const startPlacing = useEditorStore((state) => state.startPlacing);
  const selectItem = useEditorStore((state) => state.selectItem);

  const { environment, sun } = lighting;
  const full = lighting.lights.length >= MAX_LIGHTS;
  const placingLight = placing?.kind === 'light' ? placing.template : null;
  const setSun = (patch: Partial<typeof sun>, key: string) =>
    updateLighting(
      (current) => ({ ...current, mood: null, sun: { ...current.sun, ...patch } }),
      key,
    );

  const wallUnits = model ? unitsOfType(model, ['Upper']).length : 0;
  const baseUnits = model ? unitsOfType(model, ['Base', 'Tall']).length : 0;
  const selectedUnits = model ? unitsOfParts(model, selectedParts) : [];
  const partsForLed = selectedParts
    .map((key) => model?.parts[key])
    .filter((part): part is PartInfo => Boolean(part && part.sizeMm.some((size) => size > 0)));

  /** Strips of one kind for all fitting units — replacing earlier strips of that kind. */
  const lightCabinets = (kind: CabinetLightKind) => {
    if (!model) return;
    if (kind === 'inside') {
      addLights(cabinetStrips(model, 'inside', selectedUnits));
      return;
    }
    const strips = cabinetStrips(model, kind);
    const others = lighting.lights.filter(
      (light) => !(light.type === 'led' && (light.kind ?? 'under') === kind),
    );
    replaceLights([...others, ...strips]);
  };

  const lightRoom = () => {
    if (!model) return;
    if (
      lighting.lights.length > 0 &&
      !window.confirm('Replace the lights in this room with a new layout?')
    ) {
      return;
    }
    replaceLights(autoLighting(model, ceilings), { coveOn: true, allOn: true });
  };

  return (
    <>
      <Section title="Mood" icon={Sparkles}>
        <MoodButtons />
        <Tip>One click sets the sun, the sky, the view outside and which lights are on.</Tip>
      </Section>

      <Section title="Switches" icon={Power}>
        <LightSwitches />
      </Section>

      <Section title="Add a light" icon={Lamp}>
        <p className="text-xs text-neutral-500">
          {placingLight
            ? 'Click in the room where it goes · Esc cancels.'
            : 'Pick a fixture, then click in the room — or drag it in.'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {LIGHT_TEMPLATES.map((template) => (
            <LibraryCard
              key={template.id}
              title={template.name}
              subtitle={template.description}
              active={placingLight === template.id}
              disabled={full}
              onClick={() =>
                startPlacing(
                  placingLight === template.id ? null : { kind: 'light', template: template.id },
                )
              }
              onDragStart={(event) =>
                setDragPayload(event, { kind: 'light', template: template.id })
              }
            >
              <LightPicture template={template.id} />
            </LibraryCard>
          ))}
        </div>
      </Section>

      <Section title="Cabinet lighting" icon={Lightbulb}>
        <button
          type="button"
          disabled={!model || full}
          onClick={lightRoom}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg shadow-sm transition hover:brightness-110 disabled:opacity-50"
        >
          <WandSparkles size={16} /> Light this room for me
        </button>
        <Tip>
          Downlights about 1.5 m apart, LED under every wall unit, toe-kick LED under every base
          unit, cove lights on.
        </Tip>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            className={BUTTON}
            disabled={!wallUnits || full}
            onClick={() => lightCabinets('under')}
          >
            Under wall units ({wallUnits})
          </button>
          <button
            type="button"
            className={BUTTON}
            disabled={!wallUnits || full}
            onClick={() => lightCabinets('top')}
          >
            Above wall units ({wallUnits})
          </button>
          <button
            type="button"
            className={BUTTON}
            disabled={!baseUnits || full}
            onClick={() => lightCabinets('toe')}
          >
            Toe-kick ({baseUnits})
          </button>
          <button
            type="button"
            className={BUTTON}
            disabled={selectedUnits.length === 0 || full}
            title="Select cabinets first (Ctrl+click), e.g. glass-door units"
            onClick={() => lightCabinets('inside')}
          >
            Inside selected ({selectedUnits.length})
          </button>
        </div>
        {partsForLed.length > 0 && (
          <button
            type="button"
            className={cx(BUTTON, 'w-full')}
            disabled={full}
            onClick={() => addLights(partsForLed.map((part) => ledUnderPart(part)))}
          >
            LED under the{' '}
            {partsForLed.length > 1 ? `${partsForLed.length} selected parts` : 'selected part'}
          </button>
        )}
        {wallUnits + baseUnits === 0 && (
          <Tip>No cabinets found in this design — place LED strips by selecting parts instead.</Tip>
        )}
      </Section>

      <Section title="Sun and sky" icon={Sun}>
        <Segmented
          value={environment.preset}
          options={environmentPresetSchema.options.map((preset) => ({
            id: preset,
            label: ENVIRONMENT_PRESETS[preset].label,
          }))}
          onChange={(preset) =>
            updateLighting((current) => ({
              ...current,
              mood: null,
              environment: { ...current.environment, preset },
            }))
          }
        />
        <Slider
          label="Sky brightness"
          value={environment.intensity}
          display={`${Math.round(environment.intensity * 100)}%`}
          min={0}
          max={2}
          step={0.05}
          onChange={(intensity) =>
            updateLighting(
              (current) => ({
                ...current,
                mood: null,
                environment: { ...current.environment, intensity },
              }),
              'environment-intensity',
            )
          }
        />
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

      <Section title="Camera" icon={Camera}>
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

      {lighting.lights.length > 0 && (
        <Section
          title={`Lights in this room (${lighting.lights.length})`}
          icon={Palette}
          action={
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Remove every light in this room?')) replaceLights([]);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-red-600"
            >
              <Trash2 size={12} /> Remove all
            </button>
          }
        >
          <ul className="max-h-64 space-y-0.5 overflow-y-auto pr-0.5">
            {lighting.lights.map((light) => (
              <li key={light.id}>
                <button
                  type="button"
                  onClick={() => selectItem({ kind: 'light', id: light.id })}
                  className={cx(
                    'w-full truncate rounded-md px-2 py-1.5 text-left text-xs transition',
                    isItem(selectedItem, 'light', light.id)
                      ? 'bg-accent-soft text-neutral-900'
                      : 'text-neutral-700 hover:bg-neutral-100',
                  )}
                >
                  {lightName(light)}
                  <span className="text-neutral-400"> · {groupLabel(lightGroupOf(light))}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Tip>
        <Trees size={12} className="mr-1 inline" />
        Lights here are live previews; photoreal images light the room exactly.
      </Tip>
    </>
  );
}

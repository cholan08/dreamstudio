import {
  MAX_CEILINGS,
  MAX_PLACED_OBJECTS,
  type AssistantCommand,
  type AssistantTarget,
} from '@dreamstudio/shared';
import { autoLighting, cabinetStrips } from '../editor/cabinetLighting';
import { ceilingForRoom, ceilingTemplateName } from '../editor/ceilings';
import { useEditorStore } from '../editor/editorStore';
import { freeFloorSpot } from '../editor/furniture';
import { groupLabel, lightGroupOf } from '../editor/lightGroups';
import { MOODS } from '../editor/lightingMoods';
import type { SelectionGroup } from '../editor/selectionGroups';

/** One command as the designer sees it after the run. */
export interface CommandResult {
  label: string;
  done: boolean;
  /** Why it was skipped, or a hint. */
  note?: string;
}

const CABINET_LIGHTS = {
  under: 'LED under the wall units',
  top: 'LED above the wall units',
  inside: 'LED inside the cabinets',
  toe: 'Toe-kick LED',
} as const;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Names for commands that were skipped. */
const ACTION_LABELS: Record<AssistantCommand['action'], string> = {
  material: 'Material',
  colour: 'Colour',
  resetMaterial: 'Original material',
  mood: 'Mood',
  switch: 'Light switch',
  lightRoom: 'Light layout',
  cabinetLights: 'Cabinet lights',
  ceiling: 'False ceiling',
  outsideView: 'View outside',
  placeFurniture: 'Furniture',
};

class Skip extends Error {}

/**
 * Runs the assistant's commands with the editor's own actions, as one undo step. Each command
 * is checked again here (the room may have changed while Claude was answering); commands that
 * cannot run are skipped with a reason, the rest still run.
 */
export function runAssistantCommands(
  commands: AssistantCommand[],
  groups: SelectionGroup[],
): { results: CommandResult[]; changed: boolean } {
  const store = useEditorStore.getState;
  const results: CommandResult[] = [];

  const targetKeys = (target: AssistantTarget | null): { keys: string[]; label: string } => {
    if (target === 'selection') {
      const keys = store().selected;
      if (keys.length === 0) throw new Skip('Nothing is selected.');
      return { keys, label: 'Selection' };
    }
    const group = groups.find((item) => item.id === target);
    if (!group || group.keys.length === 0) throw new Skip('This room has no such parts.');
    return { keys: group.keys, label: group.label };
  };

  const runOne = (command: AssistantCommand): CommandResult => {
    const state = store();
    const model = state.model;
    if (!model) throw new Skip('The design is not loaded.');
    switch (command.action) {
      case 'material': {
        const { keys, label } = targetKeys(command.target);
        const material = command.materialId ? state.library[command.materialId] : undefined;
        if (!material) throw new Skip('That material is no longer in the library.');
        state.assign(keys, { type: 'library', materialId: material.id });
        return { label: `${label}: ${material.name}`, done: true };
      }
      case 'colour': {
        const { keys, label } = targetKeys(command.target);
        if (!command.color) throw new Skip('No colour given.');
        state.assign(keys, {
          type: 'color',
          color: command.color,
          finish: command.finish ?? 'matte',
        });
        return {
          label: `${label}: colour ${command.color} (${command.finish ?? 'matte'})`,
          done: true,
        };
      }
      case 'resetMaterial': {
        const { keys, label } = targetKeys(command.target);
        state.assign(keys, null);
        return { label: `${label}: back to its own material`, done: true };
      }
      case 'mood': {
        if (!command.mood) throw new Skip('No mood given.');
        state.applyMood(command.mood);
        const name = MOODS.find((mood) => mood.id === command.mood)?.label ?? command.mood;
        return { label: `Mood: ${name}`, done: true };
      }
      case 'switch': {
        if (!command.group) throw new Skip('No light group given.');
        const patch = {
          ...(command.on === null ? {} : { on: command.on }),
          ...(command.dim === null ? {} : { dim: command.dim }),
        };
        state.setSwitch(command.group, patch);
        const after = store().lighting.switches?.[command.group];
        const group = command.group;
        const hasLights =
          group === 'cove'
            ? state.ceilings.some((ceiling) => ceiling.coveLight.enabled)
            : state.lighting.lights.some((light) => lightGroupOf(light) === group);
        return {
          label: `${groupLabel(command.group)}: ${
            after?.on === false ? 'off' : `on at ${Math.round((after?.dim ?? 1) * 100)} %`
          }`,
          done: true,
          ...(hasLights ? {} : { note: 'The room has no lights yet.' }),
        };
      }
      case 'lightRoom': {
        state.replaceLights(autoLighting(model, state.ceilings), { coveOn: true, allOn: true });
        return { label: 'New light layout for the room', done: true };
      }
      case 'cabinetLights': {
        const kind = command.cabinetLights;
        if (!kind) throw new Skip('No kind of cabinet light given.');
        const strips = cabinetStrips(model, kind);
        if (strips.length === 0) throw new Skip('No cabinets fit this kind of light.');
        // Replaces earlier strips of the same kind (like the Lighting tool).
        const others = state.lighting.lights.filter(
          (light) => !(light.type === 'led' && (light.kind ?? 'under') === kind),
        );
        state.replaceLights([...others, ...strips]);
        return { label: `${CABINET_LIGHTS[kind]} (${strips.length} strips)`, done: true };
      }
      case 'ceiling': {
        const template = command.ceiling;
        if (!template) throw new Skip('No ceiling kind given.');
        const min = model.interiorMin ?? model.roomMin;
        const max = model.interiorMax ?? model.roomMax;
        const result = ceilingForRoom(
          template,
          [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2],
          { minX: min[0], minZ: min[2], maxX: max[0], maxZ: max[2] },
          state.ceilings,
        );
        if ('change' in result) {
          state.updateCeiling(result.change.id, result.change);
          return { label: `Ceiling changed to: ${ceilingTemplateName(template)}`, done: true };
        }
        if (state.ceilings.length >= MAX_CEILINGS)
          throw new Skip('The room has the most ceilings.');
        state.addCeiling(result.add);
        return { label: `Added: ${ceilingTemplateName(template)}`, done: true };
      }
      case 'outsideView': {
        const scene = command.outsideScene;
        if (!scene) throw new Skip('No view given.');
        state.setOutsideView({ scene });
        return {
          label: `View outside: ${scene === 'none' ? 'none' : capital(scene)}`,
          done: true,
          ...(state.windows.length === 0
            ? { note: 'It shows once the room has a window (Walls tool).' }
            : {}),
        };
      }
      case 'placeFurniture': {
        const item = command.modelId ? state.furnitureLibrary[command.modelId] : undefined;
        if (!item) throw new Skip('That model is no longer in the library.');
        if (state.furniture.length >= MAX_PLACED_OBJECTS) throw new Skip('The room is full.');
        const footprint = (
          sizeMm: [number, number, number] | null,
          scale = 1,
        ): [number, number] => [
          ((sizeMm?.[0] ?? 500) / 1000) * scale,
          ((sizeMm?.[2] ?? 500) / 1000) * scale,
        ];
        const spot = freeFloorSpot(
          model,
          state.furniture.map((object) => ({
            position: object.position,
            sizeM: footprint(state.furnitureLibrary[object.modelId]?.sizeMm ?? null, object.scale),
          })),
          footprint(item.sizeMm),
        );
        if (!spot) throw new Skip('No free space on the floor.');
        state.placeObject(item.id, spot);
        return { label: `Added: ${item.name}`, done: true, note: 'Drag it where you want it.' };
      }
    }
  };

  const changed = store().applyBatch(() => {
    for (const command of commands) {
      try {
        results.push(runOne(command));
      } catch (error) {
        results.push({
          label: ACTION_LABELS[command.action],
          done: false,
          note: error instanceof Skip ? error.message : 'This change could not be made.',
        });
      }
    }
  });
  return { results, changed };
}

import {
  ASSISTANT_TARGETS,
  type AssistantScene,
  type AssistantTarget,
  type LibraryMaterial,
  type LibraryModel,
} from '@dreamstudio/shared';
import { unitsOfParts } from '../editor/cabinetLighting';
import { aliasFor, type AliasMap, type ModelInfo, type SceneWork } from '../editor/editorStore';
import { LIGHT_GROUPS, lightGroupOf } from '../editor/lightGroups';
import type { SelectionGroup } from '../editor/selectionGroups';

export interface SummaryInput {
  model: ModelInfo;
  work: SceneWork;
  selected: string[];
  library: Record<string, LibraryMaterial>;
  aliases: AliasMap;
  furnitureLibrary: Record<string, LibraryModel>;
  /** The Select tool's groups for the visible parts (`selectionGroups`). */
  groups: SelectionGroup[];
}

const isTarget = (id: string): id is AssistantTarget =>
  (ASSISTANT_TARGETS as readonly string[]).includes(id);

const cut = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

/** What a part shows now, in words: its assignment, else its remembered choice, else its original. */
function lookOf(input: SummaryInput, key: string): string {
  const part = input.model.parts[key];
  const assignment = input.work.assignments[key];
  if (assignment?.type === 'color') return `colour ${assignment.color} ${assignment.finish}`;
  const libraryId =
    assignment?.type === 'library'
      ? assignment.materialId
      : assignment
        ? undefined
        : aliasFor(part, input.aliases);
  if (libraryId) return `${input.library[libraryId]?.name ?? 'a library material'} (library)`;
  const sourceId = assignment?.type === 'source' ? assignment.materialId : part?.sourceMaterialId;
  const source = input.model.sourceMaterials.find((material) => material.id === sourceId);
  return `${source?.name ?? 'its original material'} (from the design)`;
}

/** The most common look of a group, e.g. "Oak (library)" or "mostly Oak (library), 2 other looks". */
function groupLook(input: SummaryInput, keys: string[]): string {
  const counts = new Map<string, number>();
  for (const key of keys) {
    const look = lookOf(input, key);
    counts.set(look, (counts.get(look) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const [top] = sorted;
  if (!top) return 'nothing';
  const others = sorted.length - 1;
  return cut(
    others === 0 ? top[0] : `mostly ${top[0]}, ${others} other look${others === 1 ? '' : 's'}`,
    160,
  );
}

/**
 * The room for the design assistant: groups with their current look, the selection, lighting,
 * ceilings, windows and furniture. Names and counts only — pure (tested).
 */
export function sceneSummary(input: SummaryInput): AssistantScene {
  const { model, work } = input;
  const min = model.interiorMin ?? model.roomMin;
  const max = model.interiorMax ?? model.roomMax;
  const units = Object.values(model.units ?? {});
  const countUnits = (type: string) => units.filter((unit) => unit.type === type).length;

  const selectedUnits = unitsOfParts(model, input.selected).length;
  const selection =
    input.selected.length === 0
      ? 'nothing selected'
      : selectedUnits > 0
        ? `parts of ${selectedUnits} cabinet${selectedUnits === 1 ? '' : 's'}`
        : `${input.selected.length} part${input.selected.length === 1 ? '' : 's'}`;

  const lighting = work.lighting;
  const coveLights = work.ceilings.filter((ceiling) => ceiling.coveLight.enabled).length;

  return {
    roomSizeM: [
      Math.max(0, max[0] - min[0]),
      Math.max(0, model.ceilingY - model.floorY),
      Math.max(0, max[2] - min[2]),
    ],
    units: {
      base: countUnits('Base'),
      upper: countUnits('Upper'),
      tall: countUnits('Tall'),
      appliances: countUnits('Appliance'),
    },
    groups: input.groups
      .filter((group) => isTarget(group.id))
      .map((group) => ({
        id: group.id as AssistantTarget,
        label: cut(group.label, 80),
        parts: group.keys.length,
        material: groupLook(input, group.keys),
      })),
    selection: { parts: input.selected.length, description: selection },
    lighting: {
      mood: lighting.mood ?? null,
      sunOn: lighting.sun.enabled,
      switches: LIGHT_GROUPS.map(({ id }) => {
        const lights =
          lighting.lights.filter((light) => lightGroupOf(light) === id).length +
          (id === 'cove' ? coveLights : 0);
        const state = lighting.switches?.[id];
        return {
          group: id,
          lights,
          on: state?.on ?? true,
          dimPercent: Math.round((state?.dim ?? 1) * 100),
        };
      }),
    },
    ceilings: work.ceilings.slice(0, 50).map((ceiling) => ceiling.template),
    windows: work.windows.length,
    wallPanels: work.wallPanels.length,
    outsideView: work.outsideView.scene,
    furniture: work.furniture
      .slice(0, 100)
      .map((object) => cut(input.furnitureLibrary[object.modelId]?.name ?? 'a model', 80)),
  };
}

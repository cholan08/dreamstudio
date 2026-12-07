import type { CategoryVisibility } from '../viewer/categories';
import type { ModelInfo, PartInfo } from './editorStore';

export interface SelectionGroup {
  id: string;
  label: string;
  keys: string[];
}

export const isPartVisible = (part: PartInfo, visibility: CategoryVisibility) =>
  visibility[part.category] ?? !part.hiddenByDefault;

const isDoor = (part: PartInfo) => part.type === 'Door' && !part.hardware;

/**
 * Ready-made selections for the Select tool: whole base / wall / tall units, their doors or
 * bodies, handles, countertops, appliances and the room itself. Only visible parts; empty
 * groups are left out.
 */
export function selectionGroups(
  model: ModelInfo,
  visibility: CategoryVisibility,
): SelectionGroup[] {
  const parts = Object.values(model.parts).filter((part) => isPartVisible(part, visibility));
  const unitType = (part: PartInfo) =>
    part.unitId ? (model.units?.[part.unitId]?.type ?? null) : null;
  const pick = (id: string, label: string, test: (part: PartInfo) => boolean): SelectionGroup => ({
    id,
    label,
    keys: parts.filter(test).map((part) => part.key),
  });

  const groups: SelectionGroup[] = [
    pick('base-units', 'Base units', (part) => unitType(part) === 'Base'),
    pick('upper-units', 'Wall units', (part) => unitType(part) === 'Upper'),
    pick('tall-units', 'Tall units', (part) => unitType(part) === 'Tall'),
    pick('base-doors', 'Base unit doors', (part) => isDoor(part) && unitType(part) === 'Base'),
    pick('upper-doors', 'Wall unit doors', (part) => isDoor(part) && unitType(part) === 'Upper'),
    pick('tall-doors', 'Tall unit doors', (part) => isDoor(part) && unitType(part) === 'Tall'),
    pick(
      'base-body',
      'Base unit bodies',
      (part) => unitType(part) === 'Base' && !isDoor(part) && !part.hardware,
    ),
    pick(
      'upper-body',
      'Wall unit bodies',
      (part) => unitType(part) === 'Upper' && !isDoor(part) && !part.hardware,
    ),
    pick('handles', 'Handles & hardware', (part) => Boolean(part.hardware)),
    pick('countertops', 'Countertops', (part) => part.type === 'Top' || part.category === 'CT'),
    pick('appliances', 'Appliances', (part) => part.type === 'Appliance'),
    pick('walls', 'Walls', (part) => part.category === 'WALL'),
    pick('floor', 'Floor', (part) => part.category === 'FLOOR'),
    pick('ceiling', 'Ceiling', (part) => part.category === 'CEIL'),
  ];
  return groups.filter((group) => group.keys.length > 0);
}

/**
 * When whole units are selected: the selection split into doors, bodies and handles, so the
 * designer can narrow it to one kind (e.g. only the doors of the selected cabinets).
 */
export function selectionKinds(
  model: ModelInfo,
  keys: string[],
): { doors: string[]; body: string[]; hardware: string[] } {
  const doors: string[] = [];
  const body: string[] = [];
  const hardware: string[] = [];
  for (const key of keys) {
    const part = model.parts[key];
    if (!part) continue;
    if (part.hardware) hardware.push(key);
    else if (isDoor(part)) doors.push(key);
    else body.push(key);
  }
  return { doors, body, hardware };
}

/** Doors that the selected parts belong to. */
export function doorsOf(model: ModelInfo, keys: string[]): string[] {
  const doors = new Set<string>();
  for (const key of keys) {
    const doorId = model.parts[key]?.doorId;
    if (doorId) doors.add(doorId);
  }
  return [...doors];
}

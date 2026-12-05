import type {
  CeilingTemplate,
  ColorFinish,
  WallPanelTemplate,
  WindowTemplate,
} from '@dreamstudio/shared';
import type { LightTemplate } from './lightFixtures';

/**
 * What is dragged from a library drawer into the 3D view: a material onto a part, a model,
 * ceiling or window into the room.
 */
export type DragPayload =
  | { kind: 'material'; id: string }
  | { kind: 'color'; color: string; finish: ColorFinish }
  | { kind: 'source'; id: string }
  | { kind: 'model'; id: string }
  | { kind: 'ceiling'; template: CeilingTemplate }
  | { kind: 'window'; template: WindowTemplate }
  | { kind: 'panel'; template: WallPanelTemplate }
  | { kind: 'light'; template: LightTemplate };

export const DRAG_TYPE = 'application/x-dreamstudio-item';

export function setDragPayload(event: React.DragEvent, payload: DragPayload) {
  event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload));
  event.dataTransfer.effectAllowed = 'copy';
}

export function readDragPayload(event: React.DragEvent | DragEvent): DragPayload | null {
  const text = event.dataTransfer?.getData(DRAG_TYPE);
  if (!text) return null;
  try {
    return JSON.parse(text) as DragPayload;
  } catch {
    return null;
  }
}

export const isItemDrag = (event: React.DragEvent | DragEvent) =>
  Boolean(event.dataTransfer?.types.includes(DRAG_TYPE));

// The 3D view registers how a drop at a screen point is handled.
let dropHandler: ((payload: DragPayload, clientX: number, clientY: number) => void) | null = null;

export function setDropHandler(
  handler: (payload: DragPayload, clientX: number, clientY: number) => void,
): () => void {
  dropHandler = handler;
  return () => {
    if (dropHandler === handler) dropHandler = null;
  };
}

export const dropAt = (payload: DragPayload, clientX: number, clientY: number) =>
  dropHandler?.(payload, clientX, clientY);

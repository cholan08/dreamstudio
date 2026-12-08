import { create } from 'zustand';
import {
  DEFAULT_LIGHTING,
  DEFAULT_OUTSIDE_VIEW,
  MAX_CAMERA_VIEWS,
  MAX_CEILINGS,
  MAX_LIGHTS,
  MAX_PLACED_OBJECTS,
  MAX_WALL_PANELS,
  MAX_WINDOWS,
  matchDecorCode,
  normalizeSourceName,
  type CameraView,
  type CeilingFeature,
  type CeilingTemplate,
  type LibraryMaterial,
  type LibraryModel,
  type LightGroup,
  type Lighting,
  type LightingMood,
  type LightSwitch,
  type MaterialAlias,
  type MaterialAssignment,
  type OutsideView,
  type PlacedObject,
  type SceneData,
  type SceneLight,
  type WallPanel,
  type WallPanelTemplate,
  type WindowItem,
  type WindowTemplate,
} from '@dreamstudio/shared';
import { duplicatePosition, newObjectId } from './furniture';
import type { LightTemplate } from './lightFixtures';
import { lightGroupOf } from './lightGroups';
import { applyMood as moodFor } from './lightingMoods';

/**
 * Part key (Cabinet Vision node ID) → chosen material. Parts without an entry show their
 * remembered library material (alias) if there is one, otherwise their original.
 */
export type Assignments = Record<string, MaterialAssignment>;
export type CameraMode = 'orbit' | 'walk';
/** Tools on the left rail of the workspace. */
export type ToolId =
  | 'select'
  | 'materials'
  | 'furniture'
  | 'ceiling'
  | 'windows'
  | 'lighting'
  | 'assistant'
  | 'views'
  | 'media'
  | 'project';
/** What the handle on a selected item does. */
export type TransformMode = 'move' | 'rotate';
/** Normalized Cabinet Vision material name → library material ID. */
export type AliasMap = Record<string, string>;
type Vec3 = [number, number, number];

/** Things added to the room that can be selected, moved and removed. */
export type ItemKind = 'object' | 'light' | 'ceiling' | 'window' | 'panel';
export interface ItemRef {
  kind: ItemKind;
  id: string;
}

/** What waits to be placed with the next click in the room. */
export type Placing =
  | { kind: 'object'; modelId: string }
  | { kind: 'ceiling'; template: CeilingTemplate }
  | { kind: 'window'; template: WindowTemplate }
  | { kind: 'panel'; template: WallPanelTemplate }
  | { kind: 'light'; template: LightTemplate };

/** Plain information about one part of the loaded model (no three.js objects). */
export interface PartInfo {
  key: string;
  name: string;
  category: string;
  partId: string | null;
  hiddenByDefault: boolean;
  /** Material the part has in the imported file. */
  sourceMaterialId: string | null;
  /** Name of that material, e.g. "8355 Sf Leon Wood Light" (used for remembered choices). */
  sourceMaterialName: string | null;
  /** Size along x, y, z in millimetres. */
  sizeMm: Vec3;
  /** World-space box, metres. */
  boundsMin: Vec3;
  boundsMax: Vec3;
  /** Kind of part from the Cabinet Vision name (`Base`, `Upper`, `Door`, `Top`…), if known. */
  type?: string | null;
  /** True for hardware such as handles (`…_Widget_…` in the name). */
  hardware?: boolean;
  /** Cabinet (unit) the part belongs to, and the door it moves with (assembly IDs). */
  unitId?: string | null;
  doorId?: string | null;
}

/** A material from the imported file, for the material picker. */
export interface SourceMaterialInfo {
  id: string;
  name: string;
  color: string;
  previewUrl: string | null;
  transparent: boolean;
}

/** One material of a furniture model, which designers can give another look. */
export interface SlotInfo {
  name: string;
  color: string;
  previewUrl: string | null;
}

/** A cabinet, appliance or other unit made of several parts. */
export interface UnitInfo {
  id: string;
  /** `Base`, `Upper`, `Tall`… from its parts' names; null when unknown. */
  type: string | null;
  partKeys: string[];
}

/** A door (or drawer front, flap) that can be opened, with its handle. */
export interface DoorInfo {
  id: string;
  partKeys: string[];
  unitId: string | null;
}

export interface ModelInfo {
  parts: Record<string, PartInfo>;
  sourceMaterials: SourceMaterialInfo[];
  /** Box around the room (without hidden manufacturing detail), metres. */
  roomMin: Vec3;
  roomMax: Vec3;
  /** Underside of the ceiling (or the top of the room when there is no ceiling), metres. */
  ceilingY: number;
  /** Floor height (bottom of the room), metres. */
  floorY: number;
  /** Inside of the room on the floor plan (between the walls), metres. */
  interiorMin?: Vec3;
  interiorMax?: Vec3;
  units?: Record<string, UnitInfo>;
  doors?: Record<string, DoorInfo>;
}

/** Everything saved with a version — also what one undo step restores. */
export interface SceneWork {
  assignments: Assignments;
  lighting: Lighting;
  furniture: PlacedObject[];
  views: CameraView[];
  ceilings: CeilingFeature[];
  windows: WindowItem[];
  wallPanels: WallPanel[];
  outsideView: OutsideView;
}

const HISTORY_LIMIT = 100;
/** Changes with the same key within this time become one undo step (dragging a slider). */
const COALESCE_MS = 1500;

const sameAssignment = (a?: MaterialAssignment, b?: MaterialAssignment) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The saved work of a scene, with defaults for what older saves do not have. */
export function workFromScene(data: Partial<SceneData> | undefined): SceneWork {
  return {
    assignments: data?.materials ?? {},
    lighting: data?.lighting ?? DEFAULT_LIGHTING,
    furniture: data?.furniture ?? [],
    views: data?.views ?? [],
    ceilings: data?.ceilings ?? [],
    windows: data?.windows ?? [],
    wallPanels: data?.wallPanels ?? [],
    outsideView: data?.outsideView ?? DEFAULT_OUTSIDE_VIEW,
  };
}

/** The scene to save for the current work. */
export function sceneFromWork(work: SceneWork): SceneData {
  return {
    schemaVersion: 1,
    materials: work.assignments,
    lighting: work.lighting,
    furniture: work.furniture,
    views: work.views,
    ceilings: work.ceilings,
    windows: work.windows,
    wallPanels: work.wallPanels,
    outsideView: work.outsideView,
  };
}

const workOf = (state: SceneWork): SceneWork => ({
  assignments: state.assignments,
  lighting: state.lighting,
  furniture: state.furniture,
  views: state.views,
  ceilings: state.ceilings,
  windows: state.windows,
  wallPanels: state.wallPanels,
  outsideView: state.outsideView,
});

/**
 * Remembered choices plus decor-code matches: a Cabinet Vision material (or DXF layer) whose
 * name contains a library material's decor code (e.g. "6467 SF") shows that material.
 * Remembered choices win.
 */
export function combinedAliases(
  model: ModelInfo | null,
  library: Record<string, LibraryMaterial>,
  aliasRecords: Record<string, MaterialAlias>,
): AliasMap {
  const explicit: AliasMap = {};
  for (const alias of Object.values(aliasRecords)) explicit[alias.sourceName] = alias.materialId;
  if (!model) return explicit;
  const materials = Object.values(library);
  const derived: AliasMap = {};
  for (const part of Object.values(model.parts)) {
    const name = part.sourceMaterialName;
    if (!name) continue;
    const key = normalizeSourceName(name);
    if (key in explicit || key in derived) continue;
    const id = matchDecorCode(name, materials);
    if (id) derived[key] = id;
  }
  return { ...derived, ...explicit };
}

/** The remembered (or decor-code matched) library material for a part, if any. */
export function aliasFor(part: PartInfo | undefined, aliases: AliasMap): string | undefined {
  if (!part?.sourceMaterialName) return undefined;
  return aliases[normalizeSourceName(part.sourceMaterialName)];
}

/** Does the item exist in this work? */
export function itemExists(work: SceneWork, ref: ItemRef | null): boolean {
  if (!ref) return false;
  switch (ref.kind) {
    case 'object':
      return work.furniture.some((item) => item.id === ref.id);
    case 'light':
      return work.lighting.lights.some((item) => item.id === ref.id);
    case 'ceiling':
      return work.ceilings.some((item) => item.id === ref.id);
    case 'window':
      return work.windows.some((item) => item.id === ref.id);
    case 'panel':
      return work.wallPanels.some((item) => item.id === ref.id);
  }
}

export const isItem = (ref: ItemRef | null, kind: ItemKind, id?: string): boolean =>
  ref?.kind === kind && (id === undefined || ref.id === id);

interface EditorState extends SceneWork {
  /** Import (version) whose scene is loaded. */
  importId: string | null;
  /** Asks the camera controls to move to a view (handled once, by the matching mode). */
  cameraRequest: { view: CameraView; token: number } | null;
  /** True while a photoreal image or video renders: helpers hidden, live view paused. */
  rendering: boolean;
  past: SceneWork[];
  future: SceneWork[];
  lastChange: { key: string; at: number } | null;
  /** Goes up with every change; equal to savedRevision when everything is saved. */
  revision: number;
  savedRevision: number;
  /** Selected parts of the imported design. */
  selected: string[];
  /** Selected furniture, light, ceiling or window. */
  selectedItem: ItemRef | null;
  /** What waits to be placed with the next click in the room. */
  placing: Placing | null;
  transformMode: TransformMode;
  /** Workspace: the active tool and whether its drawer is open. */
  tool: ToolId;
  drawerOpen: boolean;
  /** Presentation mode: panels hidden, big clean view. */
  presenting: boolean;
  /** Doors shown open (live only, not saved). */
  openDoors: Record<string, true>;
  model: ModelInfo | null;
  mode: CameraMode;
  /** Company material library by ID. */
  library: Record<string, LibraryMaterial>;
  aliases: AliasMap;
  /** Alias records (for "forget"), by normalized source name. */
  aliasRecords: Record<string, MaterialAlias>;
  /** Company furniture library by ID. */
  furnitureLibrary: Record<string, LibraryModel>;
  /** Materials of each loaded furniture model (by model ID), for the inspector. */
  modelSlots: Record<string, SlotInfo[]>;

  load: (importId: string, data?: Partial<SceneData>) => void;
  setModelSlots: (modelId: string, slots: SlotInfo[]) => void;
  setModel: (model: ModelInfo | null) => void;
  setLibrary: (materials: LibraryMaterial[]) => void;
  setAliases: (aliases: MaterialAlias[]) => void;
  setFurnitureLibrary: (models: LibraryModel[]) => void;
  /** Gives the parts a material (null = back to the remembered / original one). One undo step. */
  assign: (keys: string[], assignment: MaterialAssignment | null) => void;
  /** Changes lighting. Calls with the same `coalesceKey` in quick succession are one undo step. */
  updateLighting: (update: (lighting: Lighting) => Lighting, coalesceKey?: string) => void;
  addLights: (lights: SceneLight[]) => void;
  updateLight: (id: string, patch: Partial<SceneLight>, coalesceKey?: string) => void;
  /** Waits for a click in the room to place a model, ceiling or window (null = cancel). */
  startPlacing: (placing: Placing | null) => void;
  /** Puts a model into the room and selects it. */
  placeObject: (modelId: string, position: Vec3, rotationYDeg?: number) => void;
  updateObject: (
    id: string,
    patch: Partial<Omit<PlacedObject, 'id'>>,
    coalesceKey?: string,
  ) => void;
  addCeiling: (ceiling: CeilingFeature) => void;
  updateCeiling: (
    id: string,
    patch: Partial<Omit<CeilingFeature, 'id'>>,
    coalesceKey?: string,
  ) => void;
  addWindow: (window: WindowItem) => void;
  updateWindow: (id: string, patch: Partial<Omit<WindowItem, 'id'>>, coalesceKey?: string) => void;
  addWallPanel: (panel: WallPanel) => void;
  updateWallPanel: (
    id: string,
    patch: Partial<Omit<WallPanel, 'id'>>,
    coalesceKey?: string,
  ) => void;
  setOutsideView: (patch: Partial<OutsideView>, coalesceKey?: string) => void;
  /** Morning / day / evening / night: sky, sun, lights and the view outside, as one undo step. */
  applyMood: (mood: LightingMood) => void;
  /** A group's switch and dimmer. Slider moves with the same `coalesceKey` are one undo step. */
  setSwitch: (group: LightGroup, patch: Partial<LightSwitch>, coalesceKey?: string) => void;
  /**
   * Replaces every light (e.g. "Light this room for me"); optionally turns on cove lights and
   * every switch.
   */
  replaceLights: (lights: SceneLight[], options?: { coveOn?: boolean; allOn?: boolean }) => void;
  /** Removes a piece of furniture, light, ceiling or window. */
  removeItem: (ref: ItemRef) => void;
  /** Copies furniture, a ceiling or a window next to the original and selects the copy. */
  duplicateItem: (ref: ItemRef) => void;
  selectItem: (ref: ItemRef | null) => void;
  setTransformMode: (mode: TransformMode) => void;
  /** Saves a view and returns its ID (null when the maximum is reached). */
  addView: (view: Omit<CameraView, 'id'>) => string | null;
  renameView: (id: string, name: string) => void;
  removeView: (id: string) => void;
  requestView: (view: CameraView) => void;
  consumeCameraRequest: (token: number) => void;
  setRendering: (rendering: boolean) => void;
  /**
   * Runs several actions as one undo step (the design assistant). Returns true when the work
   * changed. If `run` throws, the work goes back to how it was and the error is passed on.
   */
  applyBatch: (run: () => void) => boolean;
  undo: () => void;
  redo: () => void;
  select: (keys: string[]) => void;
  /** Adds the parts to the selection, or takes them out when all are already selected. */
  toggleSelect: (keys: string | string[]) => void;
  clearSelection: () => void;
  setTool: (tool: ToolId) => void;
  /** Shows a tool with its drawer open (never folds it away). */
  openTool: (tool: ToolId) => void;
  setDrawerOpen: (open: boolean) => void;
  setPresenting: (presenting: boolean) => void;
  /** Opens or closes doors (by door ID); `open` undefined = toggle. */
  setDoorsOpen: (doorIds: string[], open?: boolean) => void;
  markSaved: (revision: number) => void;
  setMode: (mode: CameraMode) => void;
}

const EMPTY_WORK = workFromScene(undefined);

export const useEditorStore = create<EditorState>()((set, get) => {
  /** After undo / redo: drop the selected item if it no longer exists. */
  const keepSelection = (work: SceneWork) => ({
    selectedItem: itemExists(work, get().selectedItem) ? get().selectedItem : null,
  });

  /** The work before the running `applyBatch` (its changes become one undo step). */
  let batchStart: SceneWork | null = null;

  /** Applies a change as a new undo step (or merges it into the previous one). */
  const commit = (next: Partial<SceneWork>, coalesceKey?: string) => {
    const state = get();
    if (batchStart) {
      // Inside a batch: the one undo step is added when the batch ends.
      set({ ...next, future: [], lastChange: null, revision: state.revision + 1 });
      return;
    }
    const now = Date.now();
    const merge =
      coalesceKey !== undefined &&
      state.lastChange?.key === coalesceKey &&
      now - state.lastChange.at < COALESCE_MS &&
      state.past.length > 0;
    set({
      ...next,
      past: merge ? state.past : [...state.past, workOf(state)].slice(-HISTORY_LIMIT),
      future: [],
      lastChange: coalesceKey === undefined ? null : { key: coalesceKey, at: now },
      revision: state.revision + 1,
    });
  };

  /** Replaces one item of a list by ID; no undo step when nothing changes. */
  const patchList = <T extends { id: string }>(
    list: T[],
    id: string,
    patch: Partial<T>,
  ): T[] | null => {
    const next = list.map((item) => (item.id === id ? { ...item, ...patch } : item));
    return JSON.stringify(next) === JSON.stringify(list) ? null : next;
  };

  const selectOnly = (selectedItem: ItemRef | null) => ({
    selectedItem,
    selected: [] as string[],
    placing: null,
  });

  return {
    importId: null,
    ...EMPTY_WORK,
    cameraRequest: null,
    rendering: false,
    past: [],
    future: [],
    lastChange: null,
    revision: 0,
    savedRevision: 0,
    selected: [],
    selectedItem: null,
    placing: null,
    transformMode: 'move',
    tool: 'select',
    drawerOpen: true,
    presenting: false,
    openDoors: {},
    model: null,
    mode: 'orbit',
    library: {},
    aliases: {},
    aliasRecords: {},
    furnitureLibrary: {},
    modelSlots: {},

    setModelSlots: (modelId, slots) =>
      set((state) =>
        JSON.stringify(state.modelSlots[modelId]) === JSON.stringify(slots)
          ? {}
          : { modelSlots: { ...state.modelSlots, [modelId]: slots } },
      ),

    load: (importId, data) =>
      set({
        importId,
        ...workFromScene(data),
        cameraRequest: null,
        rendering: false,
        past: [],
        future: [],
        lastChange: null,
        revision: 0,
        savedRevision: 0,
        selected: [],
        selectedItem: null,
        placing: null,
        openDoors: {},
      }),

    setModel: (model) =>
      set((state) => ({
        model,
        aliases: combinedAliases(model, state.library, state.aliasRecords),
      })),

    setLibrary: (materials) =>
      set((state) => {
        const library = Object.fromEntries(materials.map((material) => [material.id, material]));
        return { library, aliases: combinedAliases(state.model, library, state.aliasRecords) };
      }),

    setAliases: (aliases) =>
      set((state) => {
        const aliasRecords = Object.fromEntries(aliases.map((alias) => [alias.sourceName, alias]));
        return { aliasRecords, aliases: combinedAliases(state.model, state.library, aliasRecords) };
      }),

    setFurnitureLibrary: (models) =>
      set({ furnitureLibrary: Object.fromEntries(models.map((model) => [model.id, model])) }),

    assign: (keys, assignment) => {
      const { assignments, model, aliases } = get();
      const next: Assignments = { ...assignments };
      let changed = false;
      for (const key of keys) {
        const part = model?.parts[key];
        const aliasId = aliasFor(part, aliases);
        let value: MaterialAssignment | undefined = assignment ?? undefined;
        // Choosing what the part shows anyway needs no entry:
        // its original (when nothing is remembered) or its remembered library material.
        if (
          value?.type === 'source' &&
          value.materialId === (part?.sourceMaterialId ?? null) &&
          !aliasId
        ) {
          value = undefined;
        }
        if (value?.type === 'library' && value.materialId === aliasId) value = undefined;

        if (sameAssignment(next[key], value)) continue;
        if (value) next[key] = value;
        else delete next[key];
        changed = true;
      }
      if (changed) commit({ assignments: next });
    },

    updateLighting: (update, coalesceKey) => {
      const { lighting } = get();
      const next = update(lighting);
      if (JSON.stringify(next) === JSON.stringify(lighting)) return;
      commit({ lighting: next }, coalesceKey);
    },

    addLights: (lights) => {
      if (lights.length === 0) return;
      get().updateLighting((lighting) => {
        // A new light should shine: switch its group back on if it was off.
        const switches = { ...lighting.switches };
        for (const light of lights) {
          const group = lightGroupOf(light);
          const current = switches[group];
          if (current && !current.on) switches[group] = { ...current, on: true };
        }
        return {
          ...lighting,
          ...(lighting.switches ? { switches } : {}),
          lights: [...lighting.lights, ...lights].slice(0, MAX_LIGHTS),
        };
      });
      const last = lights[lights.length - 1];
      set(selectOnly(last ? { kind: 'light', id: last.id } : null));
    },

    updateLight: (id, patch, coalesceKey) =>
      get().updateLighting(
        (lighting) => ({
          ...lighting,
          lights: lighting.lights.map((light) =>
            light.id === id ? ({ ...light, ...patch } as SceneLight) : light,
          ),
        }),
        coalesceKey,
      ),

    startPlacing: (placing) =>
      set(placing ? { placing, selected: [], selectedItem: null } : { placing: null }),

    placeObject: (modelId, position, rotationYDeg = 0) => {
      const { furniture } = get();
      if (furniture.length >= MAX_PLACED_OBJECTS) return;
      const object: PlacedObject = { id: newObjectId(), modelId, position, rotationYDeg };
      commit({ furniture: [...furniture, object] });
      set(selectOnly({ kind: 'object', id: object.id }));
    },

    updateObject: (id, patch, coalesceKey) => {
      const next = patchList<PlacedObject>(get().furniture, id, patch);
      if (next) commit({ furniture: next }, coalesceKey);
    },

    addCeiling: (ceiling) => {
      const { ceilings } = get();
      if (ceilings.length >= MAX_CEILINGS) return;
      commit({ ceilings: [...ceilings, ceiling] });
      set(selectOnly({ kind: 'ceiling', id: ceiling.id }));
    },

    updateCeiling: (id, patch, coalesceKey) => {
      const next = patchList<CeilingFeature>(get().ceilings, id, patch);
      if (next) commit({ ceilings: next }, coalesceKey);
    },

    addWindow: (window) => {
      const { windows, outsideView } = get();
      if (windows.length >= MAX_WINDOWS) return;
      // The first window brings a view outside, so it does not look into nothing.
      commit({
        windows: [...windows, window],
        ...(outsideView.scene === 'none'
          ? { outsideView: { ...outsideView, scene: 'garden' } }
          : {}),
      });
      set(selectOnly({ kind: 'window', id: window.id }));
    },

    updateWindow: (id, patch, coalesceKey) => {
      const next = patchList<WindowItem>(get().windows, id, patch);
      if (next) commit({ windows: next }, coalesceKey);
    },

    addWallPanel: (panel) => {
      const { wallPanels } = get();
      if (wallPanels.length >= MAX_WALL_PANELS) return;
      commit({ wallPanels: [...wallPanels, panel] });
      set(selectOnly({ kind: 'panel', id: panel.id }));
    },

    updateWallPanel: (id, patch, coalesceKey) => {
      const next = patchList<WallPanel>(get().wallPanels, id, patch);
      if (next) commit({ wallPanels: next }, coalesceKey);
    },

    setOutsideView: (patch, coalesceKey) => {
      const { outsideView } = get();
      const next = { ...outsideView, ...patch };
      // A daytime panorama picked by hand is the one a Day mood brings back.
      if (patch.scene && ['garden', 'city', 'sea', 'hills'].includes(patch.scene)) {
        next.dayScene = patch.scene;
      }
      if (JSON.stringify(next) !== JSON.stringify(outsideView)) {
        commit({ outsideView: next }, coalesceKey);
      }
    },

    applyMood: (mood) => {
      const { lighting, outsideView } = get();
      const next = moodFor(mood, lighting, outsideView);
      commit(next);
    },

    setSwitch: (group, patch, coalesceKey) =>
      get().updateLighting((lighting) => {
        const current = lighting.switches?.[group] ?? { on: true, dim: 1 };
        // A manual change means no mood is exactly in place any more.
        return {
          ...lighting,
          mood: null,
          switches: { ...lighting.switches, [group]: { ...current, ...patch } },
        };
      }, coalesceKey),

    replaceLights: (lights, options) => {
      const { lighting, ceilings } = get();
      commit({
        lighting: {
          ...lighting,
          lights: lights.slice(0, MAX_LIGHTS),
          ...(options?.allOn ? { switches: undefined, mood: null } : {}),
        },
        ...(options?.coveOn
          ? {
              ceilings: ceilings.map((ceiling) =>
                ceiling.template === 'border' || ceiling.template === 'tray'
                  ? { ...ceiling, coveLight: { ...ceiling.coveLight, enabled: true } }
                  : ceiling,
              ),
            }
          : {}),
      });
      set({ selectedItem: null, selected: [] });
    },

    removeItem: (ref) => {
      const state = get();
      if (!itemExists(state, ref)) return;
      switch (ref.kind) {
        case 'object':
          commit({ furniture: state.furniture.filter((item) => item.id !== ref.id) });
          break;
        case 'light':
          commit({
            lighting: {
              ...state.lighting,
              lights: state.lighting.lights.filter((item) => item.id !== ref.id),
            },
          });
          break;
        case 'ceiling':
          commit({ ceilings: state.ceilings.filter((item) => item.id !== ref.id) });
          break;
        case 'window':
          commit({ windows: state.windows.filter((item) => item.id !== ref.id) });
          break;
        case 'panel':
          commit({ wallPanels: state.wallPanels.filter((item) => item.id !== ref.id) });
          break;
      }
      if (isItem(get().selectedItem, ref.kind, ref.id)) set({ selectedItem: null });
    },

    duplicateItem: (ref) => {
      const state = get();
      if (ref.kind === 'object') {
        const original = state.furniture.find((object) => object.id === ref.id);
        if (!original || state.furniture.length >= MAX_PLACED_OBJECTS) return;
        const scale = original.scale ?? 1;
        const widthM =
          ((state.furnitureLibrary[original.modelId]?.sizeMm?.[0] ?? 500) / 1000) * scale;
        const copy: PlacedObject = {
          ...original,
          id: newObjectId(),
          position: duplicatePosition(original, widthM),
        };
        commit({ furniture: [...state.furniture, copy] });
        set(selectOnly({ kind: 'object', id: copy.id }));
      } else if (ref.kind === 'ceiling') {
        const original = state.ceilings.find((item) => item.id === ref.id);
        if (!original || state.ceilings.length >= MAX_CEILINGS) return;
        const angle = (original.rotationYDeg * Math.PI) / 180;
        const step = original.widthM + 0.1;
        const copy: CeilingFeature = {
          ...original,
          id: newObjectId(),
          center: [
            original.center[0] + Math.cos(angle) * step,
            original.center[1] - Math.sin(angle) * step,
          ],
        };
        commit({ ceilings: [...state.ceilings, copy] });
        set(selectOnly({ kind: 'ceiling', id: copy.id }));
      } else if (ref.kind === 'window') {
        const original = state.windows.find((item) => item.id === ref.id);
        if (!original || state.windows.length >= MAX_WINDOWS) return;
        // Along the wall: the window's own x axis.
        const angle = (original.rotationYDeg * Math.PI) / 180;
        const step = original.widthM + 0.3;
        const [x, y, z] = original.position;
        const copy: WindowItem = {
          ...original,
          id: newObjectId(),
          position: [x + Math.cos(angle) * step, y, z - Math.sin(angle) * step],
        };
        commit({ windows: [...state.windows, copy] });
        set(selectOnly({ kind: 'window', id: copy.id }));
      } else if (ref.kind === 'light') {
        const original = state.lighting.lights.find((item) => item.id === ref.id);
        if (!original || state.lighting.lights.length >= MAX_LIGHTS) return;
        // Beside the original: along its own length (strips, tracks, wall lights) or 0.6 m along x.
        const turn = 'rotationYDeg' in original ? original.rotationYDeg : 0;
        const step =
          original.type === 'led' || original.type === 'track' ? original.lengthM + 0.05 : 0.6;
        const angle = (turn * Math.PI) / 180;
        const [x, y, z] = original.position;
        const copy = {
          ...original,
          id: newObjectId(),
          position: [x + Math.cos(angle) * step, y, z - Math.sin(angle) * step],
        } as SceneLight;
        commit({ lighting: { ...state.lighting, lights: [...state.lighting.lights, copy] } });
        set(selectOnly({ kind: 'light', id: copy.id }));
      } else if (ref.kind === 'panel') {
        const original = state.wallPanels.find((item) => item.id === ref.id);
        if (!original || state.wallPanels.length >= MAX_WALL_PANELS) return;
        // Right next to it, along the wall.
        const angle = (original.rotationYDeg * Math.PI) / 180;
        const step = original.widthM + 0.01;
        const [x, y, z] = original.position;
        const copy: WallPanel = {
          ...original,
          id: newObjectId(),
          position: [x + Math.cos(angle) * step, y, z - Math.sin(angle) * step],
        };
        commit({ wallPanels: [...state.wallPanels, copy] });
        set(selectOnly({ kind: 'panel', id: copy.id }));
      }
    },

    selectItem: (ref) => set(selectOnly(ref)),

    setTransformMode: (transformMode) => set({ transformMode }),

    addView: (view) => {
      const { views } = get();
      if (views.length >= MAX_CAMERA_VIEWS) return null;
      const id = newObjectId();
      commit({ views: [...views, { ...view, id }] });
      return id;
    },

    renameView: (id, name) => {
      const trimmed = name.trim().slice(0, 60);
      const { views } = get();
      if (!trimmed || !views.some((view) => view.id === id && view.name !== trimmed)) return;
      commit({ views: views.map((view) => (view.id === id ? { ...view, name: trimmed } : view)) });
    },

    removeView: (id) => {
      const { views } = get();
      if (views.some((view) => view.id === id)) {
        commit({ views: views.filter((view) => view.id !== id) });
      }
    },

    requestView: (view) =>
      set((state) => ({ cameraRequest: { view, token: (state.cameraRequest?.token ?? 0) + 1 } })),

    consumeCameraRequest: (token) => {
      if (get().cameraRequest?.token === token) set({ cameraRequest: null });
    },

    setRendering: (rendering) =>
      set(
        rendering ? { rendering, placing: null, selected: [], selectedItem: null } : { rendering },
      ),

    applyBatch: (run) => {
      if (batchStart) {
        // Already inside a batch: part of that one.
        run();
        return true;
      }
      const before = workOf(get());
      batchStart = before;
      try {
        run();
      } catch (error) {
        batchStart = null;
        set({ ...before, revision: get().revision + 1, ...keepSelection(before) });
        throw error;
      }
      batchStart = null;
      if (JSON.stringify(workOf(get())) === JSON.stringify(before)) return false;
      set((state) => ({
        past: [...state.past, before].slice(-HISTORY_LIMIT),
        future: [],
        lastChange: null,
      }));
      return true;
    },

    undo: () => {
      const state = get();
      const previous = state.past[state.past.length - 1];
      if (!previous) return;
      set({
        ...previous,
        past: state.past.slice(0, -1),
        future: [workOf(state), ...state.future],
        lastChange: null,
        revision: state.revision + 1,
        ...keepSelection(previous),
      });
    },

    redo: () => {
      const state = get();
      const [next, ...rest] = state.future;
      if (!next) return;
      set({
        ...next,
        past: [...state.past, workOf(state)],
        future: rest,
        lastChange: null,
        revision: state.revision + 1,
        ...keepSelection(next),
      });
    },

    select: (keys) => set({ selected: keys, selectedItem: null }),

    toggleSelect: (keys) =>
      set((state) => {
        const list = Array.isArray(keys) ? keys : [keys];
        const allIn = list.every((key) => state.selected.includes(key));
        return {
          selected: allIn
            ? state.selected.filter((key) => !list.includes(key))
            : [...state.selected, ...list.filter((key) => !state.selected.includes(key))],
          selectedItem: null,
        };
      }),

    clearSelection: () => {
      const { selected, selectedItem } = get();
      if (selected.length > 0 || selectedItem) set({ selected: [], selectedItem: null });
    },

    setTool: (tool) =>
      set((state) => ({
        tool,
        // Clicking the active tool again folds its drawer away (more room for the view).
        drawerOpen: state.tool === tool ? !state.drawerOpen : true,
        placing: state.tool === tool ? state.placing : null,
      })),

    openTool: (tool) =>
      set((state) => ({
        tool,
        drawerOpen: true,
        placing: state.tool === tool ? state.placing : null,
      })),

    setDrawerOpen: (drawerOpen) => set({ drawerOpen }),

    setPresenting: (presenting) =>
      set(
        presenting
          ? { presenting, placing: null, selected: [], selectedItem: null }
          : { presenting },
      ),

    setDoorsOpen: (doorIds, open) =>
      set((state) => {
        const openDoors = { ...state.openDoors };
        const target = open ?? !doorIds.every((id) => openDoors[id]);
        for (const id of doorIds) {
          if (target) openDoors[id] = true;
          else delete openDoors[id];
        }
        return { openDoors };
      }),

    markSaved: (revision) =>
      set((state) => ({ savedRevision: Math.max(state.savedRevision, revision) })),
    setMode: (mode) => set({ mode }),
  };
});

// Development only: lets browser checks read the editor state (`window.__editorStore`).
if (import.meta.env?.DEV && typeof window !== 'undefined') {
  (window as unknown as { __editorStore: typeof useEditorStore }).__editorStore = useEditorStore;
}

/** Identifies the material a part currently shows, to compare parts. */
export function effectiveMaterialKey(
  assignment: MaterialAssignment | undefined,
  sourceMaterialId: string | null,
  aliasLibraryId?: string,
): string {
  if (!assignment) {
    return aliasLibraryId ? `library:${aliasLibraryId}` : `source:${sourceMaterialId ?? ''}`;
  }
  switch (assignment.type) {
    case 'source':
      return `source:${assignment.materialId}`;
    case 'library':
      return `library:${assignment.materialId}`;
    case 'color':
      return `color:${assignment.color.toLowerCase()}:${assignment.finish}`;
  }
}

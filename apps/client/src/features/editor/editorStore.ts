import { create } from 'zustand';
import {
  DEFAULT_LIGHTING,
  MAX_LIGHTS,
  MAX_CAMERA_VIEWS,
  MAX_PLACED_OBJECTS,
  matchDecorCode,
  normalizeSourceName,
  type CameraView,
  type LibraryMaterial,
  type LibraryModel,
  type Lighting,
  type MaterialAlias,
  type MaterialAssignment,
  type PlacedObject,
  type SceneLight,
} from '@dreamstudio/shared';
import { duplicatePosition, newObjectId } from './furniture';

/**
 * Part key (Cabinet Vision node ID) → chosen material. Parts without an entry show their
 * remembered library material (alias) if there is one, otherwise their original.
 */
export type Assignments = Record<string, MaterialAssignment>;
export type CameraMode = 'orbit' | 'walk';
export type SidePanel = 'parts' | 'lighting' | 'furniture';
/** What the handle on selected furniture does. */
export type TransformMode = 'move' | 'rotate';
/** Normalized Cabinet Vision material name → library material ID. */
export type AliasMap = Record<string, string>;
type Vec3 = [number, number, number];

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
}

/** A material from the imported file, for the material picker. */
export interface SourceMaterialInfo {
  id: string;
  name: string;
  color: string;
  previewUrl: string | null;
  transparent: boolean;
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
}

/** What one undo step restores. */
interface Snapshot {
  assignments: Assignments;
  lighting: Lighting;
  furniture: PlacedObject[];
  views: CameraView[];
}

const HISTORY_LIMIT = 100;
/** Changes with the same key within this time become one undo step (dragging a slider). */
const COALESCE_MS = 1500;

const sameAssignment = (a?: MaterialAssignment, b?: MaterialAssignment) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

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

interface EditorState {
  /** Import (version) whose scene is loaded. */
  importId: string | null;
  assignments: Assignments;
  lighting: Lighting;
  /** Furniture placed in the room. */
  furniture: PlacedObject[];
  /** Saved camera views. */
  views: CameraView[];
  /** Asks the camera controls to move to a view (handled once, by the matching mode). */
  cameraRequest: { view: CameraView; token: number } | null;
  /** True while a photoreal image is rendered: helpers hidden, live view paused. */
  rendering: boolean;
  past: Snapshot[];
  future: Snapshot[];
  lastChange: { key: string; at: number } | null;
  /** Goes up with every change; equal to savedRevision when everything is saved. */
  revision: number;
  savedRevision: number;
  selected: string[];
  selectedLightId: string | null;
  selectedObjectId: string | null;
  /** Library model waiting to be placed with the next click in the room. */
  placingModelId: string | null;
  transformMode: TransformMode;
  panel: SidePanel;
  model: ModelInfo | null;
  mode: CameraMode;
  /** Company material library by ID. */
  library: Record<string, LibraryMaterial>;
  aliases: AliasMap;
  /** Alias records (for "forget"), by normalized source name. */
  aliasRecords: Record<string, MaterialAlias>;
  /** Company furniture library by ID. */
  furnitureLibrary: Record<string, LibraryModel>;

  load: (
    importId: string,
    assignments: Assignments,
    lighting?: Lighting,
    furniture?: PlacedObject[],
    views?: CameraView[],
  ) => void;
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
  removeLight: (id: string) => void;
  /** Picks a library model to place with the next click (null = cancel). */
  startPlacing: (modelId: string | null) => void;
  /** Puts a model into the room and selects it. */
  placeObject: (modelId: string, position: [number, number, number]) => void;
  updateObject: (
    id: string,
    patch: Partial<Omit<PlacedObject, 'id'>>,
    coalesceKey?: string,
  ) => void;
  removeObject: (id: string) => void;
  duplicateObject: (id: string) => void;
  selectObject: (id: string | null) => void;
  setTransformMode: (mode: TransformMode) => void;
  /** Saves a view and returns its ID (null when the maximum is reached). */
  addView: (view: Omit<CameraView, 'id'>) => string | null;
  renameView: (id: string, name: string) => void;
  removeView: (id: string) => void;
  requestView: (view: CameraView) => void;
  consumeCameraRequest: (token: number) => void;
  setRendering: (rendering: boolean) => void;
  undo: () => void;
  redo: () => void;
  select: (keys: string[]) => void;
  toggleSelect: (key: string) => void;
  clearSelection: () => void;
  selectLight: (id: string | null) => void;
  setPanel: (panel: SidePanel) => void;
  markSaved: (revision: number) => void;
  setMode: (mode: CameraMode) => void;
}

export const useEditorStore = create<EditorState>()((set, get) => {
  /** After undo / redo: drop the selected light or object if it no longer exists. */
  const keepSelection = (snapshot: Snapshot) => {
    const { selectedLightId, selectedObjectId } = get();
    return {
      selectedLightId: snapshot.lighting.lights.some((light) => light.id === selectedLightId)
        ? selectedLightId
        : null,
      selectedObjectId: snapshot.furniture.some((object) => object.id === selectedObjectId)
        ? selectedObjectId
        : null,
    };
  };

  /** Applies a change as a new undo step (or merges it into the previous one). */
  const commit = (next: Partial<Snapshot>, coalesceKey?: string) => {
    const { assignments, lighting, furniture, views, past, revision, lastChange } = get();
    const now = Date.now();
    const merge =
      coalesceKey !== undefined &&
      lastChange?.key === coalesceKey &&
      now - lastChange.at < COALESCE_MS &&
      past.length > 0;
    set({
      ...next,
      past: merge
        ? past
        : [...past, { assignments, lighting, furniture, views }].slice(-HISTORY_LIMIT),
      future: [],
      lastChange: coalesceKey === undefined ? null : { key: coalesceKey, at: now },
      revision: revision + 1,
    });
  };

  return {
    importId: null,
    assignments: {},
    lighting: DEFAULT_LIGHTING,
    furniture: [],
    views: [],
    cameraRequest: null,
    rendering: false,
    past: [],
    future: [],
    lastChange: null,
    revision: 0,
    savedRevision: 0,
    selected: [],
    selectedLightId: null,
    selectedObjectId: null,
    placingModelId: null,
    transformMode: 'move',
    panel: 'parts',
    model: null,
    mode: 'orbit',
    library: {},
    aliases: {},
    aliasRecords: {},
    furnitureLibrary: {},

    load: (importId, assignments, lighting = DEFAULT_LIGHTING, furniture = [], views = []) =>
      set({
        importId,
        assignments,
        lighting,
        furniture,
        views,
        cameraRequest: null,
        rendering: false,
        past: [],
        future: [],
        lastChange: null,
        revision: 0,
        savedRevision: 0,
        selected: [],
        selectedLightId: null,
        selectedObjectId: null,
        placingModelId: null,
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
      get().updateLighting((lighting) => ({
        ...lighting,
        lights: [...lighting.lights, ...lights].slice(0, MAX_LIGHTS),
      }));
      set({
        selectedLightId: lights[lights.length - 1]?.id ?? null,
        selected: [],
        selectedObjectId: null,
      });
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

    removeLight: (id) => {
      get().updateLighting((lighting) => ({
        ...lighting,
        lights: lighting.lights.filter((light) => light.id !== id),
      }));
      if (get().selectedLightId === id) set({ selectedLightId: null });
    },

    startPlacing: (modelId) =>
      set(
        modelId
          ? { placingModelId: modelId, selected: [], selectedLightId: null, selectedObjectId: null }
          : { placingModelId: null },
      ),

    placeObject: (modelId, position) => {
      const { furniture } = get();
      if (furniture.length >= MAX_PLACED_OBJECTS) return;
      const object: PlacedObject = { id: newObjectId(), modelId, position, rotationYDeg: 0 };
      commit({ furniture: [...furniture, object] });
      set({
        selectedObjectId: object.id,
        placingModelId: null,
        selected: [],
        selectedLightId: null,
      });
    },

    updateObject: (id, patch, coalesceKey) => {
      const { furniture } = get();
      const next = furniture.map((object) => (object.id === id ? { ...object, ...patch } : object));
      if (JSON.stringify(next) === JSON.stringify(furniture)) return;
      commit({ furniture: next }, coalesceKey);
    },

    removeObject: (id) => {
      const { furniture, selectedObjectId } = get();
      if (!furniture.some((object) => object.id === id)) return;
      commit({ furniture: furniture.filter((object) => object.id !== id) });
      if (selectedObjectId === id) set({ selectedObjectId: null });
    },

    duplicateObject: (id) => {
      const { furniture, furnitureLibrary } = get();
      const original = furniture.find((object) => object.id === id);
      if (!original || furniture.length >= MAX_PLACED_OBJECTS) return;
      const widthM = (furnitureLibrary[original.modelId]?.sizeMm?.[0] ?? 500) / 1000;
      const copy: PlacedObject = {
        ...original,
        id: newObjectId(),
        position: duplicatePosition(original, widthM),
      };
      commit({ furniture: [...furniture, copy] });
      set({ selectedObjectId: copy.id });
    },

    selectObject: (id) =>
      set(
        id
          ? { selectedObjectId: id, selected: [], selectedLightId: null, panel: 'furniture' }
          : { selectedObjectId: null },
      ),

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
        rendering
          ? {
              rendering,
              placingModelId: null,
              selected: [],
              selectedLightId: null,
              selectedObjectId: null,
            }
          : { rendering },
      ),

    undo: () => {
      const { past, future, assignments, lighting, furniture, views, revision } = get();
      const previous = past[past.length - 1];
      if (!previous) return;
      set({
        ...previous,
        past: past.slice(0, -1),
        future: [{ assignments, lighting, furniture, views }, ...future],
        lastChange: null,
        revision: revision + 1,
        ...keepSelection(previous),
      });
    },

    redo: () => {
      const { past, future, assignments, lighting, furniture, views, revision } = get();
      const [next, ...rest] = future;
      if (!next) return;
      set({
        ...next,
        past: [...past, { assignments, lighting, furniture, views }],
        future: rest,
        lastChange: null,
        revision: revision + 1,
        ...keepSelection(next),
      });
    },

    // Picking a part while the furniture panel is open shows the part's settings instead.
    select: (keys) =>
      set((state) => ({
        selected: keys,
        selectedLightId: null,
        selectedObjectId: null,
        ...(state.panel === 'furniture' && keys.length > 0 ? { panel: 'parts' as const } : {}),
      })),
    toggleSelect: (key) =>
      set((state) => ({
        selected: state.selected.includes(key)
          ? state.selected.filter((item) => item !== key)
          : [...state.selected, key],
        selectedLightId: null,
        selectedObjectId: null,
        ...(state.panel === 'furniture' ? { panel: 'parts' as const } : {}),
      })),
    clearSelection: () => {
      const { selected, selectedLightId, selectedObjectId } = get();
      if (selected.length > 0 || selectedLightId || selectedObjectId) {
        set({ selected: [], selectedLightId: null, selectedObjectId: null });
      }
    },
    selectLight: (id) =>
      set({
        selectedLightId: id,
        selected: id ? [] : get().selected,
        selectedObjectId: id ? null : get().selectedObjectId,
      }),
    setPanel: (panel) => set({ panel }),
    markSaved: (revision) =>
      set((state) => ({ savedRevision: Math.max(state.savedRevision, revision) })),
    setMode: (mode) => set({ mode }),
  };
});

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

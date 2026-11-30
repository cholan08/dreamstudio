import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CameraView,
  Lighting,
  PlacedObject,
  SceneData,
  SceneResponse,
} from '@dreamstudio/shared';
import { putScene, sceneKey } from '../../api/scenes';
import { useEditorStore, type Assignments } from './editorStore';

const SAVE_DELAY_MS = 800;

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

interface PendingSave {
  importId: string;
  assignments: Assignments;
  lighting: Lighting;
  furniture: PlacedObject[];
  views: CameraView[];
  revision: number;
}

/**
 * Saves the editor's choices automatically, shortly after each change.
 * Unsaved changes are also saved when switching versions or leaving the page.
 */
export function useSceneAutosave(): { status: SaveStatus; retry: () => void } {
  const queryClient = useQueryClient();
  const importId = useEditorStore((state) => state.importId);
  const revision = useEditorStore((state) => state.revision);
  const savedRevision = useEditorStore((state) => state.savedRevision);
  const [saving, setSaving] = useState(0);
  const [failed, setFailed] = useState(false);
  const pending = useRef<PendingSave | null>(null);

  const save = useCallback(
    async ({
      importId: id,
      assignments,
      lighting,
      furniture,
      views,
      revision: rev,
    }: PendingSave) => {
      const data: SceneData = {
        schemaVersion: 1,
        materials: assignments,
        lighting,
        furniture,
        views,
      };
      // Keep the cache current, so coming back to this version shows the latest choices.
      queryClient.setQueryData<SceneResponse>(sceneKey(id), (old) => ({
        importId: id,
        data,
        updatedAt: old?.updatedAt ?? null,
      }));
      setSaving((count) => count + 1);
      try {
        const response = await putScene(id, data);
        queryClient.setQueryData(sceneKey(id), response);
        const state = useEditorStore.getState();
        if (state.importId === id) state.markSaved(rev);
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        setSaving((count) => count - 1);
      }
    },
    [queryClient],
  );

  // Save a moment after the last change.
  useEffect(() => {
    if (!importId || revision === savedRevision) return;
    const state = useEditorStore.getState();
    pending.current = {
      importId,
      assignments: state.assignments,
      lighting: state.lighting,
      furniture: state.furniture,
      views: state.views,
      revision: state.revision,
    };
    const timer = setTimeout(() => {
      const next = pending.current;
      pending.current = null;
      if (next) void save(next);
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [importId, revision, savedRevision, save]);

  // Switching versions or leaving the page: save what is still waiting.
  useEffect(
    () => () => {
      const next = pending.current;
      if (next && next.importId === importId) {
        pending.current = null;
        void save(next);
      }
    },
    [importId, save],
  );

  const dirty = revision !== savedRevision;

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty && saving === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving]);

  const retry = useCallback(() => {
    const state = useEditorStore.getState();
    if (state.importId) {
      void save({
        importId: state.importId,
        assignments: state.assignments,
        lighting: state.lighting,
        furniture: state.furniture,
        views: state.views,
        revision: state.revision,
      });
    }
  }, [save]);

  const status: SaveStatus = saving > 0 ? 'saving' : failed ? 'error' : dirty ? 'unsaved' : 'saved';
  return { status, retry };
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { importSyncSchema, sceneResponseSchema, type SceneData } from '@dreamstudio/shared';
import { requestJson } from './http';

export const sceneKey = (importId: string) => ['scenes', importId] as const;

const scenePath = (importId: string) => `/imports/${encodeURIComponent(importId)}/scene`;

/** Saved editor choices of a version. Loaded once; the editor store is the source of truth after that. */
export function useScene(importId: string | null) {
  return useQuery({
    queryKey: sceneKey(importId ?? ''),
    queryFn: () => requestJson(scenePath(importId ?? ''), sceneResponseSchema),
    enabled: Boolean(importId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

export function putScene(importId: string, data: SceneData) {
  return requestJson(scenePath(importId), sceneResponseSchema, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

/** Loads a version's saved work fresh from the server (after it was replaced there). */
export const fetchScene = (importId: string) =>
  requestJson(scenePath(importId), sceneResponseSchema);

/** Re-import sync: replace a version's work with another version's, matched part by part. */
export function useCarryOver(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      fromImportId,
      toImportId,
    }: {
      fromImportId: string;
      toImportId: string;
    }) => {
      const sync = await requestJson(
        `/imports/${encodeURIComponent(toImportId)}/carry-over`,
        importSyncSchema,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fromImportId }),
        },
      );
      const scene = await fetchScene(toImportId);
      queryClient.setQueryData(sceneKey(toImportId), scene);
      return { sync, scene };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projects', projectId] }),
  });
}

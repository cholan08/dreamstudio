import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  IMPORT_FILE_FIELD,
  importSummarySchema,
  projectDetailSchema,
  projectSummarySchema,
  type CreateProjectRequest,
} from '@dreamstudio/shared';
import { apiUrl, requestJson, uploadJson } from './http';

const keys = {
  projects: ['projects'] as const,
  project: (id: string) => ['projects', id] as const,
};

export function useProjects() {
  return useQuery({
    queryKey: keys.projects,
    queryFn: () => requestJson('/projects', z.array(projectSummarySchema)),
  });
}

export function useProject(id: string) {
  return useQuery({
    queryKey: keys.project(id),
    queryFn: () => requestJson(`/projects/${encodeURIComponent(id)}`, projectDetailSchema),
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectRequest) =>
      requestJson('/projects', projectSummarySchema, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.projects }),
  });
}

/**
 * Uploads a Cabinet Vision export into a project; the server converts it (a few seconds).
 * `onProgress` gets the share uploaded (0–1); at 1 the server is converting.
 */
export function useUploadImport(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ file, onProgress }: { file: File; onProgress?: (fraction: number) => void }) => {
      const body = new FormData();
      body.append(IMPORT_FILE_FIELD, file);
      return uploadJson(
        `/projects/${encodeURIComponent(projectId)}/imports`,
        importSummarySchema,
        body,
        onProgress,
      );
    },
    // Refresh the project either way: a failed import is also recorded.
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.projects }),
  });
}

export const importModelUrl = (importId: string): string =>
  apiUrl(`/imports/${encodeURIComponent(importId)}/model.glb`);

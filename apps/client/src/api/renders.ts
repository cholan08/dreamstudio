import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { renderSchema, type RenderSettings, type VideoSettings } from '@dreamstudio/shared';
import { apiUrl, requestJson } from './http';

export const rendersKey = (projectId: string) => ['projects', projectId, 'renders'] as const;

export const renderFileUrl = (id: string, download = false): string =>
  apiUrl(`/renders/${encodeURIComponent(id)}/file${download ? '?download=1' : ''}`);

export const renderThumbnailUrl = (id: string): string =>
  apiUrl(`/renders/${encodeURIComponent(id)}/thumbnail`);

/** Photoreal images of a project (every version), newest first. */
export function useRenders(projectId: string) {
  return useQuery({
    queryKey: rendersKey(projectId),
    queryFn: () =>
      requestJson(`/projects/${encodeURIComponent(projectId)}/renders`, z.array(renderSchema)),
  });
}

export interface SaveRenderInput {
  importId: string;
  settings: RenderSettings;
  file: Blob;
  thumbnail: Blob;
}

export function useSaveRender(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ importId, settings, file, thumbnail }: SaveRenderInput) => {
      const body = new FormData();
      body.append('data', JSON.stringify(settings));
      body.append('file', file, settings.format === 'png' ? 'render.png' : 'render.jpg');
      body.append('thumbnail', thumbnail, 'thumbnail.jpg');
      return requestJson(`/imports/${encodeURIComponent(importId)}/renders`, renderSchema, {
        method: 'POST',
        body,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rendersKey(projectId) }),
  });
}

export interface SaveVideoInput {
  importId: string;
  settings: VideoSettings;
  file: Blob;
  thumbnail: Blob;
}

export function useSaveVideo(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ importId, settings, file, thumbnail }: SaveVideoInput) => {
      const body = new FormData();
      body.append('data', JSON.stringify(settings));
      body.append('file', file, 'video.mp4');
      body.append('thumbnail', thumbnail, 'thumbnail.jpg');
      return requestJson(`/imports/${encodeURIComponent(importId)}/videos`, renderSchema, {
        method: 'POST',
        body,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rendersKey(projectId) }),
  });
}

export function useDeleteRender(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      requestJson(`/renders/${encodeURIComponent(id)}`, z.object({ deleted: z.literal(true) }), {
        method: 'DELETE',
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rendersKey(projectId) }),
  });
}

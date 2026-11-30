import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { libraryModelSchema, type LibraryModel, type ModelInput } from '@dreamstudio/shared';
import { apiUrl, requestJson } from './http';

const keys = { furniture: ['furniture'] as const };

const version = (model: LibraryModel) => `?v=${encodeURIComponent(model.updatedAt)}`;

/** GLB URL; changes when the model changes, so browsers never use an old file. */
export const furnitureFileUrl = (model: LibraryModel): string =>
  apiUrl(`/furniture/${encodeURIComponent(model.id)}/file${version(model)}`);

export const furnitureThumbnailUrl = (model: LibraryModel): string | null =>
  model.hasThumbnail
    ? apiUrl(`/furniture/${encodeURIComponent(model.id)}/thumbnail${version(model)}`)
    : null;

export function useFurniture() {
  return useQuery({
    queryKey: keys.furniture,
    queryFn: () => requestJson('/furniture', z.array(libraryModelSchema)),
  });
}

export interface SaveFurnitureInput {
  id?: string;
  data: ModelInput;
  file?: File;
  thumbnail?: File;
}

/** Adds (no id) or updates a library model, with an optional new GLB and thumbnail. */
export function useSaveFurniture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data, file, thumbnail }: SaveFurnitureInput) => {
      const body = new FormData();
      body.append('data', JSON.stringify(data));
      if (file) body.append('file', file);
      if (thumbnail) body.append('thumbnail', thumbnail);
      return requestJson(
        id ? `/furniture/${encodeURIComponent(id)}` : '/furniture',
        libraryModelSchema,
        { method: id ? 'PUT' : 'POST', body },
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.furniture }),
  });
}

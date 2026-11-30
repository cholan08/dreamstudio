import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  libraryMaterialSchema,
  materialAliasSchema,
  type LibraryMaterial,
  type MaterialInput,
  type SaveAliasRequest,
  type TextureMapKind,
} from '@dreamstudio/shared';
import { apiUrl, requestJson } from './http';

const keys = { materials: ['materials'] as const, aliases: ['material-aliases'] as const };

/** Texture image URL; changes when the material changes, so browsers never show an old image. */
export const materialMapUrl = (material: LibraryMaterial, kind: TextureMapKind): string =>
  apiUrl(
    `/materials/${encodeURIComponent(material.id)}/maps/${kind}?v=${encodeURIComponent(material.updatedAt)}`,
  );

export function useMaterials() {
  return useQuery({
    queryKey: keys.materials,
    queryFn: () => requestJson('/materials', z.array(libraryMaterialSchema)),
  });
}

export interface SaveMaterialInput {
  id?: string;
  data: MaterialInput;
  files: Partial<Record<TextureMapKind, File>>;
}

/** Adds (no id) or updates a library material, with optional texture images. */
export function useSaveMaterial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data, files }: SaveMaterialInput) => {
      const body = new FormData();
      body.append('data', JSON.stringify(data));
      for (const [kind, file] of Object.entries(files)) if (file) body.append(kind, file);
      return requestJson(
        id ? `/materials/${encodeURIComponent(id)}` : '/materials',
        libraryMaterialSchema,
        {
          method: id ? 'PUT' : 'POST',
          body,
        },
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.materials }),
  });
}

export function useAliases() {
  return useQuery({
    queryKey: keys.aliases,
    queryFn: () => requestJson('/material-aliases', z.array(materialAliasSchema)),
  });
}

export function useSaveAlias() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveAliasRequest) =>
      requestJson('/material-aliases', materialAliasSchema, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.aliases }),
  });
}

export function useDeleteAlias() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      requestJson(
        `/material-aliases/${encodeURIComponent(id)}`,
        z.object({ deleted: z.literal(true) }),
        {
          method: 'DELETE',
        },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.aliases }),
  });
}

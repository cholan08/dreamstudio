import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  aiJobSchema,
  aiStatusSchema,
  isOpenAiJob,
  type AiFeature,
  assistantResponseSchema,
  type AssistantRequest,
  aiUsageSummarySchema,
  materialSuggestionsResponseSchema,
  type AiSettingsInput,
  type RunMaterialMatch,
} from '@dreamstudio/shared';
import { requestJson } from './http';

export const aiStatusKey = ['ai', 'status'] as const;
const aiUsageKey = ['ai', 'usage'] as const;

/** Can AI be used now (switch, keys set, monthly limit)? Refresh it after every AI call. */
export function useAiStatus(enabled = true) {
  return useQuery({
    queryKey: aiStatusKey,
    queryFn: () => requestJson('/ai/status', aiStatusSchema),
    staleTime: 30_000,
    enabled,
  });
}

/** Costs per feature and the latest calls of a month ("YYYY-MM"; admins). */
export function useAiUsage(month: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...aiUsageKey, month ?? 'current'],
    queryFn: () =>
      requestJson(
        `/ai/usage${month ? `?month=${encodeURIComponent(month)}` : ''}`,
        aiUsageSummarySchema,
      ),
    enabled,
  });
}

/** Company switch and monthly limit (admins). */
export function useSaveAiSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AiSettingsInput) =>
      requestJson('/ai/settings', aiStatusSchema, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
    onSuccess: (status) => queryClient.setQueryData(aiStatusKey, status),
  });
}

/** After an AI call (also a failed one): this month's use and the limit may have changed. */
function refreshAiUse(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: aiStatusKey });
  void queryClient.invalidateQueries({ queryKey: aiUsageKey });
}

/** Asks the design assistant (costs a few cents); returns its reply and commands. */
export function useAskAssistant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AssistantRequest) =>
      requestJson('/ai/assistant', assistantResponseSchema, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
    onSettled: () => refreshAiUse(queryClient),
  });
}

const suggestionsKey = (importId: string) => ['ai', 'material-suggestions', importId] as const;
const suggestionsPath = (importId: string) =>
  `/imports/${encodeURIComponent(importId)}/ai/material-suggestions`;

/** The latest AI material suggestions of a version (no AI call; null = none yet). */
export function useMaterialSuggestions(importId: string | null) {
  return useQuery({
    queryKey: suggestionsKey(importId ?? ''),
    queryFn: async () =>
      (await requestJson(suggestionsPath(importId!), materialSuggestionsResponseSchema)).result,
    enabled: Boolean(importId),
  });
}

/** Asks Claude for suggestions (costs a few cents). */
export function useRunMaterialMatch(importId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RunMaterialMatch) =>
      (
        await requestJson(suggestionsPath(importId!), materialSuggestionsResponseSchema, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        })
      ).result,
    onSuccess: (result) => queryClient.setQueryData(suggestionsKey(importId ?? ''), result),
    onSettled: () => refreshAiUse(queryClient),
  });
}

const aiJobsKey = (feature: AiFeature) => ['ai', 'jobs', feature] as const;

/**
 * Recent AI jobs of the company (e.g. 4K upscaling). Polls every 3 s while one is running — the
 * server checks fal and saves the result during these requests.
 */
export function useAiJobs(feature: AiFeature, enabled = true) {
  return useQuery({
    queryKey: aiJobsKey(feature),
    queryFn: () =>
      requestJson(`/ai/jobs?feature=${encodeURIComponent(feature)}`, z.array(aiJobSchema)),
    enabled,
    refetchInterval: (query) => (query.state.data?.some(isOpenAiJob) ? 3000 : false),
  });
}

export interface StartUpscaleInput {
  renderId: string;
  /** From the Photoreal window: the image without the logo (PNG) and the logo layer at 4K (PNG). */
  clean?: { source: Blob; overlay: Blob | null };
}

/** Starts a 4K copy of a saved image (costs a few cents). */
export function useStartUpscale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ renderId, clean }: StartUpscaleInput) => {
      let body: FormData | undefined;
      if (clean) {
        body = new FormData();
        body.append('source', clean.source, 'source.png');
        if (clean.overlay) body.append('overlay', clean.overlay, 'overlay.png');
      }
      return requestJson(`/renders/${encodeURIComponent(renderId)}/upscale`, aiJobSchema, {
        method: 'POST',
        body,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiJobsKey('UPSCALE') }),
    onSettled: () => refreshAiUse(queryClient),
  });
}

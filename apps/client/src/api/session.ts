import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { currentUserSchema, setupStatusSchema, type SetupRequest } from '@dreamstudio/shared';
import { requestJson } from './http';

/** Is the first admin still missing? */
export function useSetupStatus() {
  return useQuery({
    queryKey: ['setup'],
    queryFn: () => requestJson('/setup', setupStatusSchema),
    staleTime: Infinity,
  });
}

export function useRunSetup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SetupRequest) =>
      requestJson('/setup', setupStatusSchema, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
    onSuccess: (status) => queryClient.setQueryData(['setup'], status),
  });
}

/** The signed-in user with role and company (only fetched when signed in). */
export function useMe(userId: string | undefined) {
  return useQuery({
    queryKey: ['me', userId],
    queryFn: () => requestJson('/me', currentUserSchema),
    enabled: Boolean(userId),
  });
}

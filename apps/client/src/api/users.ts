import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { userSummarySchema, type CreateUserRequest } from '@dreamstudio/shared';
import { requestJson } from './http';

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: () => requestJson('/users', z.array(userSummarySchema)),
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserRequest) =>
      requestJson('/users', z.array(userSummarySchema), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
    onSuccess: (users) => queryClient.setQueryData(['users'], users),
  });
}

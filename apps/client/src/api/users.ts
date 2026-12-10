import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  userSummarySchema,
  type CreateUserRequest,
  type SetUserAccessRequest,
  type SetUserPasswordRequest,
} from '@dreamstudio/shared';
import { requestJson } from './http';

const usersReply = z.array(userSummarySchema);

const putJson = (body: unknown): RequestInit => ({
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** Admins: a new password for someone (ends their sessions). */
export function useSetUserPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, ...body }: SetUserPasswordRequest & { userId: string }) =>
      requestJson(`/users/${encodeURIComponent(userId)}/password`, usersReply, putJson(body)),
    onSuccess: (users) => queryClient.setQueryData(['users'], users),
  });
}

/** Admins: remove someone's access, or give it back. */
export function useSetUserAccess() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, ...body }: SetUserAccessRequest & { userId: string }) =>
      requestJson(`/users/${encodeURIComponent(userId)}/access`, usersReply, putJson(body)),
    onSuccess: (users) => queryClient.setQueryData(['users'], users),
  });
}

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

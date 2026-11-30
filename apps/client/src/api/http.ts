import { API_PREFIX } from '@dreamstudio/shared';
import type { ZodType } from 'zod';

/** Reads the `message` of a NestJS error response. */
function errorMessage(data: unknown): string | null {
  if (data && typeof data === 'object' && 'message' in data) {
    const message = (data as { message: unknown }).message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join(' ');
  }
  return null;
}

/**
 * Calls the server (`/api/...`), throws an Error with the server's message on failure,
 * and validates the response with a schema from packages/shared.
 */
export async function requestJson<T>(
  path: string,
  schema: ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`/${API_PREFIX}${path}`, init);
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(errorMessage(data) ?? `Request failed (error ${response.status}).`);
  }
  return schema.parse(data);
}

export const apiUrl = (path: string): string => `/${API_PREFIX}${path}`;

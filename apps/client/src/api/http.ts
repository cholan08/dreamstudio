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

/**
 * Sends a form (file upload) and reports how much is sent (0–1). Like `requestJson`, throws
 * the server's message on failure and checks the reply with a schema.
 */
export function uploadJson<T>(
  path: string,
  schema: ZodType<T>,
  body: FormData,
  onProgress?: (fraction: number) => void,
  method: 'POST' | 'PUT' = 'POST',
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(method, `/${API_PREFIX}${path}`);
    request.responseType = 'text';
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    request.upload.onload = () => onProgress?.(1);
    request.onload = () => {
      let data: unknown = null;
      try {
        data = JSON.parse(request.responseText);
      } catch {
        // not JSON
      }
      if (request.status < 200 || request.status >= 300) {
        reject(
          new Error(
            errorMessage(data) ??
              (request.status === 413
                ? 'The file is too large to upload.'
                : `Upload failed (error ${request.status}).`),
          ),
        );
        return;
      }
      try {
        resolve(schema.parse(data));
      } catch (error) {
        reject(error instanceof Error ? error : new Error('Unexpected reply from the server.'));
      }
    };
    request.onerror = () =>
      reject(new Error('The upload stopped — check the internet connection and try again.'));
    request.send(body);
  });
}

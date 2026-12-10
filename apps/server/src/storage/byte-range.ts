/**
 * HTTP byte ranges (`Range: bytes=…`), so the browser can jump around in a video without
 * downloading all of it. Only single ranges; anything else is ignored and the whole file is sent
 * (allowed by RFC 9110).
 */

/** Bytes `start`…`end` of a file, both included (as in `Content-Range`). */
export interface ByteRange {
  start: number;
  end: number;
}

/** A parsed request: from `start` (to `end`), or the last `suffix` bytes. */
export type RangeRequest = { start: number; end?: number } | { suffix: number };

const toInt = (digits: string): number | null => {
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
};

/** `bytes=0-99`, `bytes=100-`, `bytes=-500` → a request; anything else → null (whole file). */
export function parseRangeHeader(header: string | undefined): RangeRequest | null {
  const match = header ? /^bytes=(\d*)-(\d*)$/.exec(header.trim()) : null;
  if (!match) return null;
  const [, first = '', last = ''] = match;
  if (first === '') {
    const suffix = last === '' ? null : toInt(last);
    return suffix ? { suffix } : null;
  }
  const start = toInt(first);
  if (start === null) return null;
  if (last === '') return { start };
  const end = toInt(last);
  return end !== null && end >= start ? { start, end } : null;
}

/** The bytes to send from a file of `size` bytes; null = the range does not fit, send it all. */
export function resolveRange(request: RangeRequest, size: number): ByteRange | null {
  if (size <= 0) return null;
  if ('suffix' in request) return { start: Math.max(0, size - request.suffix), end: size - 1 };
  if (request.start >= size) return null;
  return { start: request.start, end: Math.min(request.end ?? size - 1, size - 1) };
}

/** The request as a `Range` header again (for Cloudflare R2). */
export function rangeHeaderValue(request: RangeRequest): string {
  if ('suffix' in request) return `bytes=-${request.suffix}`;
  return `bytes=${request.start}-${request.end ?? ''}`;
}

/** `bytes 0-99/1234` → the range and the whole file's size. */
export function parseContentRange(
  value: string | undefined,
): { range: ByteRange; size: number } | null {
  const match = value ? /^bytes (\d+)-(\d+)\/(\d+)$/.exec(value.trim()) : null;
  if (!match) return null;
  const [start, end, size] = match.slice(1).map(Number) as [number, number, number];
  return { range: { start, end }, size };
}

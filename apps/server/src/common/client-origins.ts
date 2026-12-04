/**
 * Addresses the client app is opened from (CORS + Better Auth trusted origins).
 * CLIENT_ORIGIN may list several, separated by commas — e.g. the custom domain and the
 * Railway address while DNS changes over.
 */
export function clientOrigins(): string[] {
  const origins = (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return origins.length > 0 ? origins : ['http://localhost:5173'];
}

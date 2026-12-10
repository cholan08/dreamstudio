import { clientOrigins } from './client-origins';

/**
 * Web security for the whole server (API + built client): response headers, a check that
 * changing requests come from our own pages, and Better Auth routes we do not use.
 * Plain functions, wired up in main.ts and tested in test/security.test.ts.
 */

/** Is the app hosted on HTTPS (Railway)? Locally it runs on plain http://localhost. */
export const isHostedOnHttps = (env: NodeJS.ProcessEnv = process.env): boolean =>
  (env.BETTER_AUTH_URL ?? '').trim().startsWith('https://');

/**
 * Headers on every response:
 * - nosniff: a file is only ever treated as the type the server says (uploads cannot turn into
 *   pages or scripts);
 * - no framing (X-Frame-Options + CSP frame-ancestors): other sites cannot show the app in a
 *   hidden frame to trick clicks;
 * - CSP base-uri / object-src / form-action: no injected <base>, plugins or forms posting
 *   elsewhere (scripts are not restricted here — that needs testing with WebGPU, workers, Sentry);
 * - referrer only within the app (project addresses are not sent to other sites);
 * - camera / microphone / location are not used, so they are switched off;
 * - HSTS (hosted only): browsers always use HTTPS for this address.
 */
export function securityHeaders(https: boolean): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy':
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
    'Referrer-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    ...(https ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
  };
}

/** Addresses our own pages are served from: CLIENT_ORIGIN plus the server's own address. */
export function trustedOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const origins = new Set(clientOrigins());
  try {
    if (env.BETTER_AUTH_URL) origins.add(new URL(env.BETTER_AUTH_URL).origin);
  } catch {
    // not a valid address: only CLIENT_ORIGIN counts
  }
  return origins;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Should a request be blocked because another website sent it (cross-site request forgery)?
 * Browsers always add `Origin` to changing requests; without one it is not a browser request
 * (it still needs a valid session cookie). Reading (GET) is never blocked here.
 */
export function isForeignRequest(
  method: string,
  origin: string | undefined,
  trusted: Set<string>,
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  if (origin === undefined || origin === '') return false;
  return !trusted.has(origin.replace(/\/+$/, ''));
}

/**
 * Better Auth's admin plugin also offers web endpoints (`/api/auth/admin/…`: list users, set
 * roles and passwords, impersonate, ban). They work across ALL companies, so they are closed;
 * user management goes through our own company-scoped `/api/users` routes. The server still
 * uses the plugin directly (`auth.api.createUser`). Normalised first, so `//`, `%2F` or
 * capital letters cannot sneak past.
 */
export function isBlockedAuthPath(path: string): boolean {
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return /^\/+api\/+auth/i.test(path); // broken encoding on a login path: refuse
  }
  const normalised = decoded
    .toLowerCase()
    .replace(/\\/g, '/')
    .replace(/\/{2,}/g, '/');
  return /^\/api\/auth\/admin(\/|$)/.test(normalised);
}

/**
 * The visitor's address, for rate limits. Railway's proxy puts it in X-Real-IP (its
 * X-Forwarded-For holds several addresses); locally there is no proxy.
 */
export function clientIp(request: {
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
}): string {
  const header = request.headers?.['x-real-ip'];
  const realIp = (Array.isArray(header) ? header[0] : header)?.trim();
  return realIp || request.ip || 'unknown';
}

/**
 * Hosting settings that must be right before the server starts (names only — never values).
 * Returns warnings; throws when signing in would be unsafe.
 */
export function checkHostingConfig(env: NodeJS.ProcessEnv = process.env): string[] {
  if (!isHostedOnHttps(env)) return [];
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? '';
  if (!secret) {
    throw new Error('BETTER_AUTH_SECRET is missing: sign-in cookies would not be safe.');
  }
  const warnings: string[] = [];
  if (secret.length < 32) warnings.push('BETTER_AUTH_SECRET should be at least 32 characters.');
  if (!env.DATABASE_URL?.trim()) warnings.push('DATABASE_URL is missing.');
  if (env.NODE_ENV !== 'production') {
    warnings.push('NODE_ENV is not "production" (libraries run in development mode).');
  }
  return warnings;
}

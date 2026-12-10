import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerModuleOptions } from '@nestjs/throttler';
import { clientIp } from './security';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Rate limits for our API (Better Auth limits its own sign-in routes: 3 tries per 10 s per
 * address). Counted per signed-in user, otherwise per address — so a whole design office behind
 * one internet address does not share one limit. Kept in memory (one server).
 *
 * The general limit is generous: opening a project loads many pictures at once. The special
 * limits protect what is expensive (uploads, imports, AI) or sensitive (setup, users).
 */
export const RATE_LIMITS = {
  /** Every API route, per user per minute (`API_RATE_LIMIT_PER_MINUTE` overrides it). */
  general: { ttl: MINUTE, limit: 600 },
  import: { ttl: HOUR, limit: 30 },
  image: { ttl: HOUR, limit: 120 },
  video: { ttl: HOUR, limit: 30 },
  aiAssistant: { ttl: MINUTE, limit: 10 },
  aiMaterials: { ttl: MINUTE, limit: 5 },
  aiUpscale: { ttl: HOUR, limit: 30 },
  setup: { ttl: HOUR, limit: 5 },
  userChanges: { ttl: HOUR, limit: 30 },
} as const;

export const TOO_MANY_REQUESTS =
  'Too many requests in a short time. Please wait a minute and try again.';

/** The general limit, unless `API_RATE_LIMIT_PER_MINUTE` sets another (e.g. for tests). */
export function throttlerOptions(env: NodeJS.ProcessEnv = process.env): ThrottlerModuleOptions {
  const override = Number(env.API_RATE_LIMIT_PER_MINUTE);
  const limit = Number.isInteger(override) && override > 0 ? override : RATE_LIMITS.general.limit;
  return {
    throttlers: [{ name: 'default', ttl: RATE_LIMITS.general.ttl, limit }],
    errorMessage: TOO_MANY_REQUESTS,
  };
}

/** Whose requests are counted together: the signed-in user, otherwise the visitor's address. */
export function trackerFor(request: {
  user?: { id?: string };
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
}): string {
  return request.user?.id ? `user:${request.user.id}` : `ip:${clientIp(request)}`;
}

/** Runs after AuthGuard (registered right after it in AuthModule), so the user is known. */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(request: Record<string, unknown>): Promise<string> {
    return Promise.resolve(trackerFor(request as Parameters<typeof trackerFor>[0]));
  }
}

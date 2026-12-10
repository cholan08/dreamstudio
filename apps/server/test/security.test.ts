import { describe, expect, it } from 'vitest';
import { RATE_LIMITS, throttlerOptions, trackerFor } from '../src/common/rate-limit';
import {
  checkHostingConfig,
  clientIp,
  isBlockedAuthPath,
  isForeignRequest,
  isHostedOnHttps,
  securityHeaders,
  trustedOrigins,
} from '../src/common/security';

describe('security headers', () => {
  it('always: no sniffing, no framing, no plugins, referrer only inside the app', () => {
    const headers = securityHeaders(false);
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(headers['Content-Security-Policy']).toContain("object-src 'none'");
    expect(headers['Referrer-Policy']).toBe('same-origin');
    expect(headers['Permissions-Policy']).toContain('camera=()');
  });

  it('HSTS only when hosted on HTTPS (never on localhost)', () => {
    expect(securityHeaders(false)['Strict-Transport-Security']).toBeUndefined();
    expect(securityHeaders(true)['Strict-Transport-Security']).toBe('max-age=31536000');
    expect(isHostedOnHttps({ BETTER_AUTH_URL: 'https://dreamstudio.example.test' })).toBe(true);
    expect(isHostedOnHttps({ BETTER_AUTH_URL: 'http://localhost:3000' })).toBe(false);
    expect(isHostedOnHttps({})).toBe(false);
  });
});

describe('requests from other websites', () => {
  const trusted = new Set(['https://app.example.test', 'http://localhost:5173']);

  it('blocks changing requests whose Origin is another site', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'post']) {
      expect(isForeignRequest(method, 'https://evil.example.test', trusted)).toBe(true);
    }
    expect(isForeignRequest('POST', 'null', trusted)).toBe(true);
  });

  it('lets our own pages, reading, and non-browser requests through', () => {
    expect(isForeignRequest('POST', 'https://app.example.test', trusted)).toBe(false);
    expect(isForeignRequest('POST', 'https://app.example.test/', trusted)).toBe(false);
    expect(isForeignRequest('PUT', 'http://localhost:5173', trusted)).toBe(false);
    expect(isForeignRequest('GET', 'https://evil.example.test', trusted)).toBe(false);
    expect(isForeignRequest('POST', undefined, trusted)).toBe(false);
  });

  it("trusts CLIENT_ORIGIN and the server's own address", () => {
    const origins = trustedOrigins({ BETTER_AUTH_URL: 'https://api.example.test/some/path' });
    expect(origins.has('https://api.example.test')).toBe(true);
    expect(trustedOrigins({ BETTER_AUTH_URL: 'not a url' }).size).toBeGreaterThan(0);
  });
});

describe("Better Auth's admin endpoints (all companies) are closed", () => {
  it('blocks them in every spelling', () => {
    for (const path of [
      '/api/auth/admin/list-users',
      '/api/auth/admin/impersonate-user',
      '/api/auth/admin',
      '/api/auth//admin/set-role',
      '/API/AUTH/Admin/set-user-password',
      '/api/auth/admin%2Fban-user',
      '/api/auth/%61dmin/remove-user',
      '/api/auth\\admin/list-users',
      '/api/auth/admin/%E0%A4%A',
    ]) {
      expect(isBlockedAuthPath(path)).toBe(true);
    }
  });

  it('leaves sign-in, sessions and our own routes alone', () => {
    for (const path of [
      '/api/auth/sign-in/email',
      '/api/auth/get-session',
      '/api/auth/change-password',
      '/api/auth/sign-out',
      '/api/users',
      '/api/administration',
      '/api/auth/administrator',
      '/projects/broken%E0%A4%A', // broken encoding outside login: not this check's business
    ]) {
      expect(isBlockedAuthPath(path)).toBe(false);
    }
  });
});

describe('rate limits', () => {
  it('count per signed-in user, otherwise per visitor address (Railway: X-Real-IP)', () => {
    expect(trackerFor({ user: { id: 'u1' }, headers: { 'x-real-ip': '1.2.3.4' } })).toBe('user:u1');
    expect(trackerFor({ headers: { 'x-real-ip': ' 1.2.3.4 ' }, ip: '10.0.0.1' })).toBe(
      'ip:1.2.3.4',
    );
    expect(trackerFor({ headers: {}, ip: '10.0.0.1' })).toBe('ip:10.0.0.1');
    expect(clientIp({ headers: { 'x-real-ip': ['5.6.7.8', '9.9.9.9'] } })).toBe('5.6.7.8');
    expect(clientIp({})).toBe('unknown');
  });

  it('use the general limit unless API_RATE_LIMIT_PER_MINUTE sets a valid one', () => {
    const limitOf = (env: NodeJS.ProcessEnv) =>
      (throttlerOptions(env) as { throttlers: { limit: number }[] }).throttlers[0]!.limit;
    expect(limitOf({})).toBe(RATE_LIMITS.general.limit);
    expect(limitOf({ API_RATE_LIMIT_PER_MINUTE: '20' })).toBe(20);
    expect(limitOf({ API_RATE_LIMIT_PER_MINUTE: '-1' })).toBe(RATE_LIMITS.general.limit);
    expect(limitOf({ API_RATE_LIMIT_PER_MINUTE: 'lots' })).toBe(RATE_LIMITS.general.limit);
  });

  it('are stricter for expensive and sensitive actions than for normal use', () => {
    const perMinute = (rule: { ttl: number; limit: number }) => (rule.limit * 60_000) / rule.ttl;
    for (const rule of [RATE_LIMITS.import, RATE_LIMITS.aiAssistant, RATE_LIMITS.setup]) {
      expect(perMinute(rule)).toBeLessThan(perMinute(RATE_LIMITS.general));
    }
  });
});

describe('hosting settings check', () => {
  const hosted = {
    BETTER_AUTH_URL: 'https://app.example.test',
    BETTER_AUTH_SECRET: 'x'.repeat(40),
    DATABASE_URL: 'postgres://example',
    NODE_ENV: 'production',
  };

  it('is quiet locally and when everything is set', () => {
    expect(checkHostingConfig({ BETTER_AUTH_URL: 'http://localhost:3000' })).toEqual([]);
    expect(checkHostingConfig(hosted)).toEqual([]);
  });

  it('refuses to start hosted without a sign-in secret', () => {
    expect(() => checkHostingConfig({ ...hosted, BETTER_AUTH_SECRET: ' ' })).toThrow(
      'BETTER_AUTH_SECRET is missing',
    );
  });

  it('warns (names only) about a short secret, no database, development mode', () => {
    const warnings = checkHostingConfig({
      ...hosted,
      BETTER_AUTH_SECRET: 'short-secret-value',
      DATABASE_URL: '',
      NODE_ENV: 'development',
    });
    expect(warnings).toHaveLength(3);
    expect(warnings.join(' ')).not.toContain('short-secret-value');
  });
});

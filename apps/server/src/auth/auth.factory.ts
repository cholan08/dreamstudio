import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { admin } from 'better-auth/plugins';
import { createAccessControl } from 'better-auth/plugins/access';
import { adminAc, defaultStatements } from 'better-auth/plugins/admin/access';
import { clientOrigins } from '../common/client-origins';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * Roles. Admins may manage users (Better Auth's admin permissions);
 * designers have no user-management permissions.
 */
const accessControl = createAccessControl(defaultStatements);
const roles = {
  admin: accessControl.newRole({ ...adminAc.statements }),
  designer: accessControl.newRole({ user: [], session: [] }),
};

/**
 * Better Auth: email + password sign-in and sessions (cookie-based).
 * Public sign-up is off — the first admin is created by /api/setup, later users by admins.
 */
export function createAuth(prisma: PrismaService) {
  return betterAuth({
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    trustedOrigins: clientOrigins(),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
    },
    // Client IP for sign-in rate limiting. Railway's proxy sets X-Real-IP to the visitor's address;
    // its X-Forwarded-For holds several addresses, which Better Auth will not trust on its own.
    // Without this, all visitors share one rate-limit bucket ("too many requests" for everyone).
    advanced: {
      ipAddress: { ipAddressHeaders: ['x-real-ip', 'x-forwarded-for'] },
    },
    plugins: [admin({ ac: accessControl, roles, defaultRole: 'designer', adminRoles: ['admin'] })],
  });
}

export type Auth = ReturnType<typeof createAuth>;

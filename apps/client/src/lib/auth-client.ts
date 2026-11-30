import { createAuthClient } from 'better-auth/react';

/**
 * Better Auth client. The API is on the same origin under /api/auth
 * (Vite proxies /api to the server in development), so no baseURL is needed.
 */
export const authClient = createAuthClient();

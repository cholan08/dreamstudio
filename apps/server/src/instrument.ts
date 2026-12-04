/**
 * Sentry error monitoring for the server. Imported first in main.ts, before any other module,
 * so Sentry can instrument Nest, Express and the database driver.
 *
 * Off unless SENTRY_DSN is set (Railway). Privacy: client designs, customer names and file names
 * are confidential, so nothing about users or requests is collected — only the error, its stack
 * trace (our code) and performance timings. See docs/TECH-STACK.md (Sentry).
 */
import { existsSync } from 'node:fs';
import * as Sentry from '@sentry/nestjs';

// main.ts loads .env too, but Sentry needs the DSN before anything else starts.
if (existsSync('.env')) process.loadEnvFile('.env');

// Stack traces point at the TypeScript source (dist/*.js.map) instead of compiled JavaScript.
process.setSourceMapsEnabled(true);

const dsn = process.env.SENTRY_DSN;
const environment = process.env.RAILWAY_ENVIRONMENT_NAME ?? process.env.NODE_ENV ?? 'development';

if (dsn) {
  Sentry.init({
    dsn,
    environment,
    // Railway sets the deployed commit; the client build uses the same release name.
    release: process.env.RAILWAY_GIT_COMMIT_SHA,
    // Every request locally, 10 % in production (enough to spot slow routes, cheap).
    tracesSampleRate: environment === 'production' ? 0.1 : 1.0,
    dataCollection: {
      userInfo: false, // no user id / email / IP address
      cookies: false,
      httpHeaders: false,
      httpBodies: [], // request and response bodies can hold project and customer names
      urlQueryParams: false,
      databaseQueryData: false, // query parameters and results hold client data
      stackFrameVariables: false, // local variables can hold file contents and names
    },
  });
}

/**
 * Sentry error monitoring for the browser app. Imported first in main.tsx.
 *
 * Off unless VITE_SENTRY_DSN is set at build time (Railway). Privacy: client designs, customer
 * names and file names are confidential, so no user data, request data or Session Replay is
 * sent — only the error, its stack trace (our code) and performance timings.
 * See docs/TECH-STACK.md (Sentry).
 */
import * as Sentry from '@sentry/react';
import { useEffect } from 'react';
import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router';

const dsn = import.meta.env.VITE_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.PROD ? 'production' : 'development',
    // The release (deployed commit) is added by the Sentry Vite plugin at build time.
    integrations: [
      // Page loads and navigations, named by route pattern (/projects/:projectId), not by ID.
      Sentry.reactRouterBrowserTracingIntegration({
        useEffect,
        useLocation,
        useNavigationType,
        createRoutesFromChildren,
        matchRoutes,
      }),
    ],
    // Every page load locally, 10 % in production.
    tracesSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
    // Links browser traces to server traces; the API is on the same address.
    tracePropagationTargets: [/^\/api\//],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
  });
}

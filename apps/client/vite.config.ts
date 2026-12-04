import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Last: uploads source maps to Sentry (readable production stack traces) and removes them from
    // the build output, so they are never public. Only on Railway, where SENTRY_AUTH_TOKEN is set.
    sentryVitePlugin({
      org: 'xenoware',
      project: 'dreamstudio-frontend',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      disable: !process.env.SENTRY_AUTH_TOKEN,
      // Same release name as the server (the deployed commit).
      release: { name: process.env.RAILWAY_GIT_COMMIT_SHA },
      telemetry: false,
    }),
  ],
  server: {
    port: 5173,
    // In development, send /api requests to the NestJS server
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});

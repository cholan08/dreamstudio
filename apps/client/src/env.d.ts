/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Sentry key for the browser app (dreamstudio-frontend). Unset = Sentry off. */
  readonly VITE_SENTRY_DSN?: string;
}

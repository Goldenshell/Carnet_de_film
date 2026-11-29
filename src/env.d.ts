/// <reference types="vite/client" />

/** Injecté par vite.config.ts : vrai si aucun jeton TMDB ni proxy n'est configuré. */
declare const __MODE_DEMO__: boolean;

interface ImportMetaEnv {
  readonly VITE_TMDB_PROXY?: string;
}

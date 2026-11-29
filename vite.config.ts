/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Le jeton TMDB est lu côté serveur de dev uniquement (pas de préfixe VITE_),
// il n'est donc jamais inclus dans le code envoyé au navigateur.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const token = env.TMDB_TOKEN ?? "";
  // En prod, VITE_TMDB_PROXY indique l'URL du Worker Cloudflare.
  const proxyProd = env.VITE_TMDB_PROXY ?? "";
  const modeDemo = mode === "test" ? true : !token && !proxyProd;

  return {
    // Chemins relatifs : l'appli (et son service worker) marche aussi dans un sous-dossier.
    base: "./",
    plugins: [react()],
    define: {
      __MODE_DEMO__: JSON.stringify(modeDemo),
    },
    server: {
      proxy: token
        ? {
            "/tmdb": {
              target: "https://api.themoviedb.org",
              changeOrigin: true,
              rewrite: (path) => path.replace(/^\/tmdb/, ""),
              headers: { Authorization: `Bearer ${token}` },
            },
          }
        : undefined,
    },
    test: {
      environment: "node",
    },
  };
});

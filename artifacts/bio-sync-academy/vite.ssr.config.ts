/**
 * vite.ssr.config.ts — Vite SSR build configuration.
 *
 * Used by the prerender step:
 *   vite build --config vite.ssr.config.ts --ssr src/entry-server.tsx
 *
 * Key points:
 * - Does NOT require PORT or BASE_PATH (not a dev server config).
 * - Aliases AuthContext and MaiaContext to SSR-safe mocks so Clerk and
 *   browser globals are never accessed during prerender.
 * - Outputs to dist/server/ (separate from the client bundle in dist/public/).
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  define: {
    "import.meta.env.FEATURE_MODEL_INQUIRIES": JSON.stringify(
      process.env.FEATURE_MODEL_INQUIRIES === "true" ? "true" : "false",
    ),
    "import.meta.env.FEATURE_PATHWAYS_PUBLIC": JSON.stringify(
      process.env.FEATURE_PATHWAYS_PUBLIC === "true",
    ),
  },
  plugins: [react()],
  resolve: {
    alias: [
      // Swap context files and PageMeta to SSR-safe no-ops
      {
        find: /.*\/contexts\/AuthContext(\.(tsx|ts))?$/,
        replacement: path.resolve(import.meta.dirname, "src/ssr/mock-auth"),
      },
      {
        find: /.*\/contexts\/MaiaContext(\.(tsx|ts))?$/,
        replacement: path.resolve(import.meta.dirname, "src/ssr/mock-maia"),
      },
      {
        find: /.*\/components\/PageMeta(\.(tsx|ts))?$/,
        replacement: path.resolve(import.meta.dirname, "src/ssr/mock-page-meta"),
      },
      {
        find: "@",
        replacement: path.resolve(import.meta.dirname, "src"),
      },
    ],
    dedupe: ["react", "react-dom"],
  },
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/server"),
    emptyOutDir: true,
    ssr: true,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, "src/entry-server.tsx"),
    },
  },
  ssr: {
    noExternal: [
      "react-helmet-async",
      "@tanstack/react-query",
    ],
  },
});

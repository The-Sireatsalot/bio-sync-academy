import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import fs from "fs";

// Replit's dev overlay is optional — it only renders inside Replit, so it is
// loaded lazily and skipped everywhere else (Freebuff, local, CI).
async function replitOverlay(): Promise<Plugin | null> {
  if (!process.env.REPL_ID) return null;
  try {
    const mod = await import("@replit/vite-plugin-runtime-error-modal");
    return mod.default();
  } catch {
    return null;
  }
}

const rawPort = process.env.PORT ?? "5173";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? "/";

/**
 * Adds Cache-Control and Last-Modified headers to discovery file responses
 * (/.well-known/* and /llms.txt) in both dev-server and preview modes.
 */
function discoveryHeadersPlugin(): Plugin {
  const DISCOVERY_PATTERN = /^\/(\.well-known\/.*|llms\.txt)$/;

  function applyDiscoveryHeaders(
    req: { url?: string },
    res: {
      setHeader: (name: string, value: string) => void;
      getHeader: (name: string) => string | number | string[] | undefined;
    },
    next: () => void,
    publicDir: string,
  ) {
    const url = req.url?.split("?")[0] ?? "";
    if (!DISCOVERY_PATTERN.test(url)) {
      next();
      return;
    }

    // Cache-Control: 1-hour cache, publicly cacheable
    res.setHeader("Cache-Control", "public, max-age=3600");

    // Last-Modified: use the file's actual mtime when available
    try {
      const filePath = path.join(publicDir, url);
      const stat = fs.statSync(filePath);
      res.setHeader("Last-Modified", stat.mtime.toUTCString());
    } catch {
      // File not found on disk (dev mode, not yet generated) — skip header
    }

    next();
  }

  return {
    name: "discovery-headers",

    configureServer(server) {
      const publicDir = path.resolve(import.meta.dirname, "public");
      server.middlewares.use((req, res, next) => {
        applyDiscoveryHeaders(req, res, next, publicDir);
      });
    },

    configurePreviewServer(server) {
      const publicDir = path.resolve(import.meta.dirname, "dist/public");
      server.middlewares.use((req, res, next) => {
        applyDiscoveryHeaders(req, res, next, publicDir);
      });
    },
  };
}

/**
 * Mirrors the published response-header policy when using `vite preview`.
 * The published static service applies the same rules from `.replit`.
 */
function publishedCacheHeadersPlugin(): Plugin {
  return {
    name: "published-cache-headers",
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        if (url.startsWith("/assets/")) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        } else {
          res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
        }
        next();
      });
    },
  };
}

const overlayPlugin = await replitOverlay();

export default defineConfig({
  base: basePath,
  define: {
    "import.meta.env.FEATURE_MODEL_INQUIRIES": JSON.stringify(
      process.env.FEATURE_MODEL_INQUIRIES === "true" ? "true" : "false",
    ),
    "import.meta.env.FEATURE_PATHWAYS_PUBLIC": JSON.stringify(
      process.env.FEATURE_PATHWAYS_PUBLIC === "true",
    ),
  },
  plugins: [
    react(),
    tailwindcss({ optimize: false }),
    ...(overlayPlugin ? [overlayPlugin] : []),
    discoveryHeadersPlugin(),
    publishedCacheHeadersPlugin(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
    },
    headers: {
      Link: '</.well-known/api-catalog>; rel="api-catalog", </llms.txt>; rel="describedby"',
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    headers: {
      Link: '</.well-known/api-catalog>; rel="api-catalog", </llms.txt>; rel="describedby"',
    },
  },
});

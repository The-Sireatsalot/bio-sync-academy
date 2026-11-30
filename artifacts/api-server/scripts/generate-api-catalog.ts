/**
 * generate-api-catalog.ts — CLI entrypoint only.
 *
 * Reads the pure buildCatalog() from catalog-builder.ts (no side effects)
 * and writes the result to disk.  Nothing is imported that triggers a write.
 *
 * Usage (developer update command — NOT used by CI):
 *   pnpm --filter @workspace/api-server generate:catalog
 *
 * Run this whenever you add or change entries in src/routes/manifest.ts,
 * then commit the updated api-catalog file.
 */

import { writeFileSync, mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { buildCatalog } from "./catalog-builder.js";
import { ROUTE_MANIFEST } from "../src/routes/manifest.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(__dirname, "../../..");
const outPath = path.join(
  workspaceRoot,
  "artifacts/bio-sync-academy/public/.well-known/api-catalog"
);

const catalog = buildCatalog();
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(catalog, null, 2) + "\n", "utf-8");

const totalEndpoints = ROUTE_MANIFEST.reduce(
  (sum, g) => sum + g.endpoints.length,
  0
);
console.log(
  `✅  api-catalog written to ${path.relative(workspaceRoot, outPath)}`
);
console.log(
  `   ${ROUTE_MANIFEST.length} route groups · ${totalEndpoints} endpoints`
);
console.log(
  `\n   Commit the updated file so check:docs passes in CI.`
);

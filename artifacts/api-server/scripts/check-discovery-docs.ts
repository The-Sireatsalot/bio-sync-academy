/**
 * check-discovery-docs.ts — CI freshness guard for discovery documents.
 *
 * Imports buildCatalog from catalog-builder.ts (pure, no side effects),
 * so running this script NEVER writes to disk.  Any stale committed file
 * will cause a byte-for-byte mismatch and a non-zero exit.
 *
 * What it checks:
 *   1. Every router imported in src/routes/index.ts has a matching entry in
 *      src/routes/manifest.ts (KNOWN_ROUTER_KEYS).
 *   2. Every route group in the manifest is still imported in routes/index.ts.
 *   3. Actual router.METHOD(path) declarations in each route file are compared
 *      against the manifest — flags undocumented code routes AND manifest
 *      entries with no matching code declaration.
 *   4. The committed api-catalog is compared byte-for-byte against a fresh
 *      in-memory generation.  Fails if they differ (no file is written).
 *   5. Every manifest endpoint's full metadata (description, auth) matches
 *      the committed catalog.
 *   6. llms.txt exists and is non-empty.
 *
 * Usage (CI — does NOT write any files):
 *   pnpm --filter @workspace/api-server check:docs
 *
 * To fix a stale catalog run (developer update command):
 *   pnpm --filter @workspace/api-server generate:catalog
 * Then commit the result.
 *
 * Exit codes:
 *   0 — all checks pass
 *   1 — one or more checks failed
 */

import { readFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { KNOWN_ROUTER_KEYS, ROUTE_MANIFEST } from "../src/routes/manifest.js";
// Import ONLY from the pure builder — importing from generate-api-catalog.ts
// would trigger its top-level file-write side effect.
import { buildCatalog, type CatalogEndpoint } from "./catalog-builder.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(__dirname, "../../..");
const routesDir = path.join(__dirname, "../src/routes");
const routesIndexPath = path.join(routesDir, "index.ts");
const catalogPath = path.join(
  workspaceRoot,
  "artifacts/bio-sync-academy/public/.well-known/api-catalog"
);
const llmsTxtPath = path.join(
  workspaceRoot,
  "artifacts/bio-sync-academy/public/llms.txt"
);

// Matches:  router.get("/some/path",    router.post(`/some/:id`,  etc.
// Captures: [1] method, [2] path string
const ROUTE_DECL_RE =
  /\brouter\.(get|post|put|patch|delete|all)\(\s*["'`](\/[^"'`]*)["'`]/gi;

let failed = false;

function fail(msg: string) {
  console.error(`\n❌  ${msg}`);
  failed = true;
}

function ok(msg: string) {
  console.log(`✅  ${msg}`);
}

function warn(msg: string) {
  console.warn(`⚠️   ${msg}`);
}

// ─── 1. Parse routes/index.ts for imported router variable names ──────────────

const indexSource = readFileSync(routesIndexPath, "utf-8");
const importRegex = /^import\s+(\w+)\s+from\s+["']\.\/([^"']+)["']/gm;
const importedRouters = new Map<string, string>(); // varName → filename (no extension)
let m: RegExpExecArray | null;
while ((m = importRegex.exec(indexSource)) !== null) {
  importedRouters.set(m[1], m[2]);
}

// ─── 2. Every imported router must be in the manifest ────────────────────────

const undocumented: string[] = [];
for (const routerKey of importedRouters.keys()) {
  if (!KNOWN_ROUTER_KEYS.has(routerKey)) {
    undocumented.push(routerKey);
  }
}

if (undocumented.length > 0) {
  fail(
    `The following routers are imported in routes/index.ts but NOT documented\n` +
    `   in src/routes/manifest.ts. Add an entry for each, then re-run:\n\n` +
    `     pnpm --filter @workspace/api-server generate:catalog\n\n` +
    undocumented.map((k) => `   • ${k}`).join("\n")
  );
} else {
  ok(`All ${importedRouters.size} routers in routes/index.ts are documented in the manifest.`);
}

// ─── 3. Every manifest entry must still be imported in routes/index.ts ────────

const stale: string[] = [];
for (const group of ROUTE_MANIFEST) {
  if (!importedRouters.has(group.routerKey)) {
    stale.push(`${group.routerKey} (${group.title})`);
  }
}

if (stale.length > 0) {
  fail(
    `The following manifest entries have no matching import in routes/index.ts.\n` +
    `   Either add the router back, or remove the entry from the manifest:\n\n` +
    stale.map((k) => `   • ${k}`).join("\n")
  );
} else {
  ok(`Manifest has no stale entries — all routerKeys exist in routes/index.ts.`);
}

// ─── 4. Parse actual router declarations and diff against manifest ─────────────
//
// For each imported router, read the route file and extract every
// router.METHOD("/path") declaration.  Compare the resulting set against
// what the manifest declares for that group — flags routes added to code
// but not yet documented, and manifest entries with no code counterpart.

const manifestIndex = new Map<
  string, // routerKey
  Map<string, string> // "METHOD /api/path" → description
>();
for (const group of ROUTE_MANIFEST) {
  const epMap = new Map<string, string>();
  for (const ep of group.endpoints) {
    epMap.set(`${ep.method} ${ep.path}`, ep.description);
  }
  manifestIndex.set(group.routerKey, epMap);
}

const allCodeRoutes = new Map<string, Set<string>>(); // routerKey → Set<"METHOD /api/path">

for (const [routerKey, filename] of importedRouters) {
  const filePath = path.join(routesDir, `${filename}.ts`);
  if (!existsSync(filePath)) {
    warn(`Route file not found: ${filePath} (skipping declaration parse)`);
    continue;
  }

  const source = readFileSync(filePath, "utf-8");
  const declared = new Set<string>();
  const re = new RegExp(ROUTE_DECL_RE.source, "gi");
  let dm: RegExpExecArray | null;
  while ((dm = re.exec(source)) !== null) {
    const method = dm[1].toUpperCase();
    const rawPath = dm[2];
    // Routes are mounted under /api by express; normalise paths that don't include it
    const normPath = rawPath.startsWith("/api/") || rawPath === "/api"
      ? rawPath
      : `/api${rawPath}`;
    declared.add(`${method} ${normPath}`);
  }
  allCodeRoutes.set(routerKey, declared);
}

let routeDeclCheckPassed = true;
for (const [routerKey, manifestEps] of manifestIndex) {
  const codeEps = allCodeRoutes.get(routerKey);
  if (!codeEps) continue; // file not found; already warned above

  const inCodeOnly = [...codeEps].filter((r) => !manifestEps.has(r));
  const inManifestOnly = [...manifestEps.keys()].filter((r) => !codeEps.has(r));

  if (inCodeOnly.length > 0) {
    routeDeclCheckPassed = false;
    fail(
      `[${routerKey}] Routes declared in the route file but missing from the manifest.\n` +
      `   Add them to src/routes/manifest.ts then run generate:catalog:\n\n` +
      inCodeOnly.map((r) => `   • ${r}`).join("\n")
    );
  }

  if (inManifestOnly.length > 0) {
    routeDeclCheckPassed = false;
    fail(
      `[${routerKey}] Manifest endpoints with no matching router.METHOD(path) in the route file.\n` +
      `   Remove them from the manifest or add them to the route file:\n\n` +
      inManifestOnly.map((r) => `   • ${r}`).join("\n")
    );
  }
}

if (routeDeclCheckPassed) {
  const totalCodeRoutes = [...allCodeRoutes.values()].reduce(
    (sum, s) => sum + s.size,
    0
  );
  ok(
    `Route declaration check passed — ${totalCodeRoutes} code declarations match the manifest.`
  );
}

// ─── 5. Committed catalog matches freshly generated output ───────────────────
//
// buildCatalog() produces deterministic JSON (no timestamp).
// No file is written here — a mismatch means the committed file is stale.

if (!existsSync(catalogPath)) {
  fail(
    `api-catalog file not found at:\n   ${catalogPath}\n\n` +
    `   Run:  pnpm --filter @workspace/api-server generate:catalog\n` +
    `   Then commit the result.`
  );
} else {
  const committedRaw = readFileSync(catalogPath, "utf-8");
  const freshRaw = JSON.stringify(buildCatalog(), null, 2) + "\n";

  if (committedRaw !== freshRaw) {
    fail(
      `The committed api-catalog is out of date.\n` +
      `   Re-generate it and commit the result:\n\n` +
      `     pnpm --filter @workspace/api-server generate:catalog`
    );
  } else {
    ok(`Committed api-catalog matches freshly generated output (byte-for-byte).`);
  }

  // ─── 6. Full metadata validation: manifest vs. committed catalog ──────────

  try {
    const catalog = JSON.parse(committedRaw);
    const catalogGroups = catalog?.apis?.[0]?.routeGroups ?? [];

    const catalogDeep = new Map<string, CatalogEndpoint>();
    for (const g of catalogGroups) {
      for (const ep of (g.endpoints ?? []) as CatalogEndpoint[]) {
        catalogDeep.set(`${ep.method} ${ep.path}`, ep);
      }
    }

    const metadataMismatches: string[] = [];
    for (const group of ROUTE_MANIFEST) {
      for (const ep of group.endpoints) {
        const key = `${ep.method} ${ep.path}`;
        const catalogEp = catalogDeep.get(key);
        if (group.publicDiscovery === false || ep.publicDiscovery === false) {
          if (catalogEp) metadataMismatches.push(`${key} — internal endpoint leaked into public catalog`);
          continue;
        }
        if (!catalogEp) {
          metadataMismatches.push(`${key} — missing from catalog`);
          continue;
        }
        const expectedAuth = ep.auth ?? "required";
        if (catalogEp.description !== ep.description) {
          metadataMismatches.push(
            `${key} — description mismatch\n` +
            `     manifest:  "${ep.description}"\n` +
            `     catalog:   "${catalogEp.description}"`
          );
        }
        if (catalogEp.auth !== expectedAuth) {
          metadataMismatches.push(
            `${key} — auth mismatch (manifest: ${expectedAuth}, catalog: ${catalogEp.auth})`
          );
        }
      }
    }

    if (metadataMismatches.length > 0) {
      fail(
        `Endpoint metadata mismatches between manifest and catalog:\n` +
        metadataMismatches.map((s) => `   • ${s}`).join("\n") + `\n\n` +
        `   Re-run:  pnpm --filter @workspace/api-server generate:catalog`
      );
    } else {
      ok(`All endpoint metadata (description, auth) matches between manifest and catalog.`);
    }
  } catch {
    fail(`api-catalog file could not be parsed as JSON.`);
  }
}

// ─── 7. llms.txt exists and is non-empty ─────────────────────────────────────

if (!existsSync(llmsTxtPath)) {
  fail(
    `llms.txt not found at:\n   ${llmsTxtPath}\n\n` +
    `   Create or restore this file. See https://llmstxt.org for the format.`
  );
} else {
  const llmsContent = readFileSync(llmsTxtPath, "utf-8").trim();
  if (llmsContent.length < 100) {
    fail(
      `llms.txt looks suspiciously short (${llmsContent.length} chars). ` +
      `Check that it contains the full platform description.`
    );
  } else {
    ok(`llms.txt exists and is non-empty (${llmsContent.length} chars).`);
  }
}

// ─── Summary ─────────────────────────────────────────────────────────────────

if (failed) {
  console.error(
    "\n⚠️  Discovery doc check FAILED. Fix the issues above before merging.\n"
  );
  process.exit(1);
} else {
  console.log("\n🎉  All discovery doc checks passed.\n");
  process.exit(0);
}

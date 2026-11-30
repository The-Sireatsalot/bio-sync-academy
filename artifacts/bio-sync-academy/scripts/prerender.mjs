/**
 * prerender.mjs
 *
 * Post-build step that produces one static index.html per public route.
 * Each file contains:
 *   - Route-specific <title>, meta description, canonical, og:*, twitter:*
 *   - Full server-rendered HTML inside <div id="root">
 *
 * SINGLE SOURCE OF TRUTH: ROUTE_META, BLOG_POSTS, DISCOVERY_DETAIL_ROUTES,
 * and MARKETPLACE_DETAIL_ROUTES are imported from the SSR bundle
 * (dist/server/entry-server.js) which re-exports them from their source
 * modules. This ensures the prerender always uses the same metadata as
 * the running app — no separate inline copy.
 *
 * Build order (see package.json "build" script):
 *   1. vite build                     → dist/public/  (client bundle + shell)
 *   2. vite build --ssr               → dist/server/  (SSR bundle + metadata exports)
 *   3. node scripts/prerender.mjs     → stamps per-route index.html files
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir   = path.resolve(__dirname, "..", "dist", "public");
const serverDir = path.resolve(__dirname, "..", "dist", "server");
const shellPath = path.join(distDir, "index.html");

// ---------------------------------------------------------------------------
// Constants (not route-specific — not in routeMeta.ts)
// ---------------------------------------------------------------------------
const SITE_URL   = "https://biosyncacademy.com";
const SITE_NAME  = "Bio-Sync Academy";
const OG_IMAGE   = `${SITE_URL}/opengraph.jpg`;
const OG_IMAGE_W = "1200";
const OG_IMAGE_H = "630";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function esc(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildHeadTags({ title, description, canonicalPath }) {
  const canon = `${SITE_URL}${canonicalPath === "/" ? "" : canonicalPath}`;
  const t = esc(title);
  const d = esc(description);
  const u = esc(canon);

  return `<title>${t}</title>
    <meta name="description" content="${d}" />
    <link rel="canonical" href="${u}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${u}" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:width" content="${OG_IMAGE_W}" />
    <meta property="og:image:height" content="${OG_IMAGE_H}" />
    <meta property="og:site_name" content="${esc(SITE_NAME)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />
    <meta name="twitter:image" content="${OG_IMAGE}" />`;
}

function writeRoute(routePath, appHtml, headTags, cleanShell) {
  let output = cleanShell.replace(
    '<div id="root"></div>',
    `<div id="root">${appHtml}</div>`,
  );
  output = output.replace("<head>", `<head>\n    ${headTags}`);

  const segments = routePath === "/" ? [] : routePath.replace(/^\//, "").split("/");
  const routeDir = path.join(distDir, ...segments);
  fs.mkdirSync(routeDir, { recursive: true });

  fs.writeFileSync(path.join(routeDir, "index.html"), output, "utf-8");
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

if (!fs.existsSync(shellPath)) {
  console.error("[prerender] dist/public/index.html not found — run vite build first.");
  process.exit(1);
}

const rawShell = fs.readFileSync(shellPath, "utf-8");
if (!rawShell.includes('<div id="root"></div>')) {
  console.error(
    "[prerender] dist/public/index.html already stamped (no empty root div).\n" +
    "           Run 'vite build --config vite.config.ts' first to get a clean shell.",
  );
  process.exit(1);
}

const serverEntry = path.join(serverDir, "entry-server.js");
if (!fs.existsSync(serverEntry)) {
  console.error("[prerender] dist/server/entry-server.js not found — run SSR build first.");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Import from the SSR bundle — single source of truth for all metadata
// ---------------------------------------------------------------------------

const {
  render,
  ROUTE_META,
  BLOG_POSTS,
  SSR_ROUTE_PATHS,
  PATHWAYS_RELATED_ROUTES,
  DISCOVERY_DETAIL_ROUTES,
  MARKETPLACE_DETAIL_ROUTES,
} = await import(serverEntry);

const pathwaysPublic = process.env.FEATURE_PATHWAYS_PUBLIC === "true";
if (!pathwaysPublic) {
  const sitemapPath = path.join(distDir, "sitemap.xml");
  if (fs.existsSync(sitemapPath)) {
    const sitemap = fs.readFileSync(sitemapPath, "utf-8").replace(
      /<url>\s*<loc>[^<]+<\/loc>[\s\S]*?<\/url>/g,
      (entry) => {
        const loc = entry.match(/<loc>([^<]+)<\/loc>/)?.[1];
        if (!loc) return entry;
        const pathname = new URL(loc).pathname.replace(/\/+$/, "") || "/";
        const shouldHide = PATHWAYS_RELATED_ROUTES.some(
          (route) => pathname === route || pathname.startsWith(`${route}/`),
        );
        return shouldHide ? "" : entry;
      },
    );
    fs.writeFileSync(sitemapPath, sitemap, "utf-8");
  }
}

// ---------------------------------------------------------------------------
// Assert every ROUTE_META path has an explicit SSR route (not the wildcard 404).
// This catches the soft-404 prerender bug early: a missing route in
// entry-server.tsx renders the 404 page into the static HTML with a 200 status.
// ---------------------------------------------------------------------------

const ssrRouteSet = new Set(SSR_ROUTE_PATHS);
const missingFromSsr = Object.keys(ROUTE_META).filter(
  (p) => !ssrRouteSet.has(p) && p !== "/blog/:id",
);

if (missingFromSsr.length > 0) {
  console.error(
    "[prerender] MISSING SSR ROUTES: the following ROUTE_META paths have no explicit" +
    " SSR route in entry-server.tsx and will prerender as 404:\n" +
    missingFromSsr.map((p) => `  ${p}`).join("\n"),
  );
  process.exit(1);
}

console.log("[prerender] SSR route coverage check passed.");

// ---------------------------------------------------------------------------
// Build route list:
//   - static hub routes
//   - blog posts (one per post)
//   - discovery detail pages (one per item slug)
//   - marketplace detail pages (one per item slug)
//
// Note: /learn/:slug and /community/thread/:slug are intentionally excluded —
// those pages carry noindex and are not meant for search indexation.
// ---------------------------------------------------------------------------

const staticRoutes = Object.entries(ROUTE_META).map(([routePath, meta]) => ({
  routePath,
  title: meta.title,
  description: meta.description,
}));

const blogRoutes = BLOG_POSTS.map((post) => ({
  routePath: `/blog/${post.id}`,
  title: `${post.title} — ${SITE_NAME}`,
  description: post.excerpt,
}));

const allRoutes = [
  ...staticRoutes,
  ...blogRoutes,
  ...DISCOVERY_DETAIL_ROUTES,
  ...MARKETPLACE_DETAIL_ROUTES,
];

// ---------------------------------------------------------------------------
// Defensively strip ALL SEO meta tags from the shell so there are no
// duplicates regardless of what index.html contains. Prerender injects the
// canonical set per-route. Each pattern targets only the SEO tags — not
// charset, viewport, robots, favicon, or font preconnects.
// ---------------------------------------------------------------------------

function stripSeoTags(html) {
  return html
    // <title>...</title>
    .replace(/<title>[^<]*<\/title>\s*/gi, "")
    // <meta name="description" ...>
    .replace(/<meta\s+name="description"[^>]*\/?>\s*/gi, "")
    // <link rel="canonical" ...>
    .replace(/<link\s+rel="canonical"[^>]*\/?>\s*/gi, "")
    // <meta property="og:*" ...>
    .replace(/<meta\s+property="og:[^"]*"[^>]*\/?>\s*/gi, "")
    // <meta name="twitter:*" ...>
    .replace(/<meta\s+name="twitter:[^"]*"[^>]*\/?>\s*/gi, "");
}

const cleanShell = stripSeoTags(rawShell);

// ---------------------------------------------------------------------------
// Prerender loop
// ---------------------------------------------------------------------------

let count = 0;

for (const { routePath, title, description } of allRoutes) {
  try {
    const appHtml = render(routePath);
    const headTags = buildHeadTags({ title, description, canonicalPath: routePath });
    writeRoute(routePath, appHtml, headTags, cleanShell);
    count++;
    console.log(`[prerender] ${routePath}`);
  } catch (err) {
    console.warn(`[prerender] WARN: failed to render ${routePath}: ${err.message}`);
    // Metadata-only fallback: no empty root div, head tags still injected
    const headTags = buildHeadTags({ title, description, canonicalPath: routePath });
    let output = cleanShell.replace("<head>", `<head>\n    ${headTags}`);
    const segments = routePath === "/" ? [] : routePath.replace(/^\//, "").split("/");
    const routeDir = path.join(distDir, ...segments);
    fs.mkdirSync(routeDir, { recursive: true });
    fs.writeFileSync(path.join(routeDir, "index.html"), output, "utf-8");
    count++;
    console.log(`[prerender] ${routePath} (metadata-only fallback)`);
  }
}

const detailCount = DISCOVERY_DETAIL_ROUTES.length + MARKETPLACE_DETAIL_ROUTES.length;
console.log(
  `\n[prerender] Done. ${count} routes written ` +
  `(${staticRoutes.length} static + ${blogRoutes.length} blog posts + ${detailCount} detail pages).`
);

// ---------------------------------------------------------------------------
// Build-time assertion: verify no route has duplicate SEO meta tags.
// A duplicate canonical, og:title, or twitter:title is an SEO error.
// ---------------------------------------------------------------------------

let assertionFailed = false;

for (const { routePath } of allRoutes) {
  const segments = routePath === "/" ? [] : routePath.replace(/^\//, "").split("/");
  const filePath = path.join(distDir, ...segments, "index.html");
  const html = fs.readFileSync(filePath, "utf-8");

  const canonicalCount = (html.match(/<link\s+rel="canonical"/gi) || []).length;
  const ogTitleCount   = (html.match(/<meta\s+property="og:title"/gi) || []).length;
  const twitterTitleCount = (html.match(/<meta\s+name="twitter:title"/gi) || []).length;
  const titleCount     = (html.match(/<title>/gi) || []).length;

  const dupes = [];
  if (canonicalCount > 1)     dupes.push(`canonical ×${canonicalCount}`);
  if (ogTitleCount > 1)       dupes.push(`og:title ×${ogTitleCount}`);
  if (twitterTitleCount > 1)  dupes.push(`twitter:title ×${twitterTitleCount}`);
  if (titleCount > 1)         dupes.push(`<title> ×${titleCount}`);

  if (dupes.length > 0) {
    console.error(`[prerender] DUPLICATE META in ${routePath}: ${dupes.join(", ")}`);
    assertionFailed = true;
  }
}

if (assertionFailed) {
  console.error("[prerender] ASSERTION FAILED: duplicate SEO tags detected. Fix index.html or prerender.mjs.");
  process.exit(1);
}

console.log("[prerender] Assertion passed: no duplicate SEO tags in any route.");

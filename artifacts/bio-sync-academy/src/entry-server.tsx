/**
 * entry-server.tsx — Vite SSR entry point.
 *
 * Compiled by `vite build --config vite.ssr.config.ts --ssr` and output to
 * dist/server/entry-server.js. The prerender script imports this bundle and
 * calls render(url) per public route.
 *
 * Three context files are aliased to SSR-safe no-ops in vite.ssr.config.ts:
 *   AuthContext  → src/ssr/mock-auth    (no Clerk)
 *   MaiaContext  → src/ssr/mock-maia   (no browser APIs)
 *   PageMeta     → src/ssr/mock-page-meta (no-op to avoid inline meta tags)
 *
 * Head metadata is injected by the prerender script from routeMeta.ts.
 */
import React from "react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route } from "react-router-dom";

import { AuthProvider } from "./contexts/AuthContext";
import { MaiaProvider } from "./contexts/MaiaContext";

import HomePage from "./pages/HomePage";
import PricingPage from "./pages/PricingPage";
import NclexPage from "./pages/NclexPage";
import MaiaPage from "./pages/MaiaPage";
import ClinicalToolsPage from "./pages/ClinicalToolsPage";
import DrugCardsPage from "./pages/DrugCardsPage";
import PathwaysPage from "./pages/PathwaysPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import DiscoveryDetailPage, { DISCOVERY_ITEMS } from "./pages/DiscoveryDetailPage";
import CommunityPage from "./pages/CommunityPage";
import LearnPage from "./pages/LearnPage";
import MarketplacePage from "./pages/MarketplacePage";
import MarketplaceItemPage, { MARKETPLACE_ITEMS } from "./pages/MarketplaceItemPage";
import BlogPage from "./pages/BlogPage";
import BlogPostPage from "./pages/BlogPostPage";
import KnowledgeWebPage from "./pages/KnowledgeWebPage";
import AffiliatePage from "./pages/AffiliatePage";
import PrivacyPage from "./pages/PrivacyPage";
import TermsPage from "./pages/TermsPage";
import RefundPage from "./pages/RefundPage";
import NclexPharmacologyStudyPage from "./pages/NclexPharmacologyStudyPage";
import ModelsPage from "./pages/ModelsPage";
import NotFoundPage from "./pages/NotFoundPage";
import { PATHWAYS_PUBLIC_AT_BUILD } from "./lib/pathwayFeatureConfig";

// Re-export metadata so prerender.mjs can import a single source of truth.
export { ROUTE_META } from "./lib/routeMeta";
export { PATHWAYS_RELATED_ROUTES } from "./lib/pathwayFeatureConfig";
export { BLOG_POSTS } from "./lib/blogPosts";

/**
 * Explicit set of paths that have a concrete SSR route (not the wildcard 404).
 * prerender.mjs asserts every ROUTE_META key appears here so soft-404 regressions
 * are caught at build time.
 */
const ALWAYS_PRERENDERED_ROUTE_PATHS: string[] = [
  "/",
  "/pricing",
  "/models",
  "/nclex",
  "/maia",
  "/clinical",
  "/drugs",
  "/learn",
  "/blog",
  "/affiliate",
  "/privacy",
  "/terms",
  "/refund",
  "/nclex-pharmacology-study",
];

const PATHWAYS_PRERENDERED_ROUTE_PATHS = PATHWAYS_PUBLIC_AT_BUILD
  ? ["/pathways", "/discovery", "/community", "/marketplace", "/knowledge-web"]
  : [];

export const SSR_ROUTE_PATHS: string[] = [
  ...ALWAYS_PRERENDERED_ROUTE_PATHS,
  ...PATHWAYS_PRERENDERED_ROUTE_PATHS,
];

// ---------------------------------------------------------------------------
// Detail route slug inventories — imported by prerender.mjs
// ---------------------------------------------------------------------------

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const DISCOVERY_DETAIL_ROUTES = PATHWAYS_PUBLIC_AT_BUILD ? DISCOVERY_ITEMS.map((item) => ({
  routePath: `/discovery/${slugify(item.title)}`,
  title: `${item.title} — Discovery — Bio-Sync Academy`,
  description: item.description,
})) : [];

export const MARKETPLACE_DETAIL_ROUTES = PATHWAYS_PUBLIC_AT_BUILD ? MARKETPLACE_ITEMS.map((item) => ({
  routePath: `/marketplace/${slugify(item.title)}`,
  title: `${item.title} — Marketplace — Bio-Sync Academy`,
  description: item.description,
})) : [];

export function render(url: string): string {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return renderToString(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MaiaProvider>
          <StaticRouter location={url}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/models" element={<ModelsPage />} />
              <Route path="/nclex" element={<NclexPage />} />
              <Route path="/maia" element={<MaiaPage />} />
              <Route path="/clinical" element={<ClinicalToolsPage />} />
              <Route path="/drugs" element={<DrugCardsPage />} />
              {PATHWAYS_PUBLIC_AT_BUILD && (
                <>
                  <Route path="/pathways" element={<PathwaysPage />} />
                  <Route path="/discovery" element={<DiscoveryPage />} />
                  <Route path="/discovery/:slug" element={<DiscoveryDetailPage />} />
                  <Route path="/community" element={<CommunityPage />} />
                  <Route path="/marketplace" element={<MarketplacePage />} />
                  <Route path="/marketplace/:slug" element={<MarketplaceItemPage />} />
                  <Route path="/knowledge-web" element={<KnowledgeWebPage />} />
                </>
              )}
              <Route path="/learn" element={<LearnPage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/blog/:id" element={<BlogPostPage />} />
              <Route path="/affiliate" element={<AffiliatePage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/refund" element={<RefundPage />} />
              <Route path="/nclex-pharmacology-study" element={<NclexPharmacologyStudyPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </StaticRouter>
        </MaiaProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

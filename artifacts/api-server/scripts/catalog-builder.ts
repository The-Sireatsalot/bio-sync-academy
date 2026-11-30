/**
 * catalog-builder.ts — pure, side-effect-free catalog builder.
 *
 * Imported by both generate-api-catalog.ts (CLI writer) and
 * check-discovery-docs.ts (freshness check) so that importing
 * buildCatalog() never writes anything to disk.
 */

import { ROUTE_MANIFEST, type RouteGroup, type RouteEndpoint } from "../src/routes/manifest.js";

export interface CatalogEndpoint {
  method: string;
  path: string;
  description: string;
  auth: string;
}

export interface CatalogRouteGroup {
  title: string;
  description: string;
  endpoints: CatalogEndpoint[];
}

export interface ApiCatalog {
  $schema: string;
  generatedBy: string;
  /** ISO timestamp — update this when a new API group or endpoint ships. */
  updatedAt: string;
  apis: Array<{
    title: string;
    description: string;
    baseUrl: string;
    openapiUrl: string;
    contact: { url: string };
    routeGroups: CatalogRouteGroup[];
  }>;
}

/**
 * Static API catalog version date.
 * Bump this (ISO string) whenever a meaningful API change ships so that
 * agents querying /.well-known/api-catalog know the data is fresh.
 */
export const API_CATALOG_UPDATED_AT = "2025-07-01T00:00:00.000Z";

/** Pure builder — no file I/O. Output is deterministic (no timestamp). */
export function buildCatalog(): ApiCatalog {
  const routeGroups: CatalogRouteGroup[] = ROUTE_MANIFEST
    .filter(group => group.publicDiscovery !== false)
    .map((group: RouteGroup) => ({
    title: group.title,
    description: group.description,
    endpoints: group.endpoints.filter(ep => ep.publicDiscovery !== false).map((ep: RouteEndpoint) => ({
      method: ep.method,
      path: ep.path,
      description: ep.description,
      auth: ep.auth ?? "required",
    })),
  }));

  return {
    $schema: "https://biosyncacademy.com/schemas/api-catalog/v1",
    generatedBy: "artifacts/api-server/scripts/generate-api-catalog.ts",
    updatedAt: API_CATALOG_UPDATED_AT,
    apis: [
      {
        title: "Bio-Sync Academy REST API",
        description:
          "Server-side API for the Bio-Sync Academy nursing education platform. " +
          "Provides endpoints for authentication, study pathways, NCLEX question " +
          "generation and practice, MAIA AI tutoring, drug reference data, clinical " +
          "calculators, med math practice, community features, and subscription management.",
        baseUrl: "/api",
        openapiUrl: "/openapi.json",
        contact: { url: "https://biosyncacademy.com" },
        routeGroups,
      },
    ],
  };
}

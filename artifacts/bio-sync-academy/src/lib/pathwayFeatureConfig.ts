export const PATHWAYS_PUBLIC_AT_BUILD =
  import.meta.env.FEATURE_PATHWAYS_PUBLIC === true;

export const PATHWAYS_RELATED_ROUTES = [
  "/pathways",
  "/knowledge-web",
  "/discovery",
  "/community",
  "/marketplace",
] as const;

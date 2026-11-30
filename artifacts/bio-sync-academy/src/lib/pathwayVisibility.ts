import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { api } from "./api";
import { isAdminEmail } from "./admin";
export { PATHWAYS_PUBLIC_AT_BUILD, PATHWAYS_RELATED_ROUTES } from "./pathwayFeatureConfig";

export interface PublicFeatureFlags {
  pathwaysPublic: boolean;
}

export function usePathwaysAvailability() {
  const { user } = useAuth();
  const flags = useQuery<PublicFeatureFlags>({
    queryKey: ["public-feature-flags"],
    queryFn: () => api.config.features(),
    staleTime: 60_000,
    retry: false,
  });

  const isAdmin = isAdminEmail(user?.email);
  const pathwaysPublic = flags.data?.pathwaysPublic === true;

  return {
    isAdmin,
    isLoading: flags.isLoading && !isAdmin,
    pathwaysPublic,
    canAccessPathways: pathwaysPublic || isAdmin,
  };
}

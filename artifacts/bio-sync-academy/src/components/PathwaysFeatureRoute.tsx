import type { ReactNode } from "react";
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import PageMeta from "./PageMeta";
import { usePathwaysAvailability } from "../lib/pathwayVisibility";

export default function PathwaysFeatureRoute({
  children,
}: {
  children: ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAdmin, isLoading, pathwaysPublic, canAccessPathways } =
    usePathwaysAvailability();
  const noIndex = !pathwaysPublic;
  const metadata = (
    <PageMeta
      title="Temporarily unavailable — Bio-Sync Academy"
      description="This section is temporarily unavailable."
      path={location.pathname}
      noIndex={noIndex}
    />
  );

  useEffect(() => {
    if (isLoading || canAccessPathways || isAdmin) return;
    const redirectTimer = window.setTimeout(
      () => navigate("/dashboard", { replace: true }),
      0,
    );
    return () => window.clearTimeout(redirectTimer);
  }, [canAccessPathways, isAdmin, isLoading, navigate]);

  if (isLoading && !isAdmin) {
    return (
      <>
        {metadata}
        <div
          role="status"
          className="min-h-[40vh] flex items-center justify-center text-[#8A9BB0]"
        >
          Checking availability…
        </div>
      </>
    );
  }

  if (!canAccessPathways) {
    return (
      <>
        {metadata}
        <div
          role="status"
          className="min-h-[40vh] flex items-center justify-center text-[#8A9BB0]"
        >
          This section is temporarily unavailable. Returning to your dashboard…
        </div>
      </>
    );
  }

  return (
    <>
      {noIndex && metadata}
      {children}
    </>
  );
}

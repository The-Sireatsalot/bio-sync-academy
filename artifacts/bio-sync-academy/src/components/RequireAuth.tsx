import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

/**
 * Route guard that redirects unauthenticated users to /sign-in,
 * storing the current location so we can return them after login.
 */
export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { isAuthenticated, loading, authError } = useAuth();

  if (loading || authError) return null;
  if (isAuthenticated) return children;
  return (
    <Navigate
      to="/sign-in"
      state={{ from: location }}
      replace
    />
  );
}

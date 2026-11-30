/**
 * mock-auth.tsx — SSR-safe drop-in replacement for AuthContext.
 * Aliased in vite.ssr.config.ts so Clerk is never imported during prerender.
 */
import React, { createContext, useContext } from "react";

type User = {
  id: string;
  name: string;
  email: string;
  plan: "free" | "pro" | "pro_plus" | "max";
  avatar: string | null;
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  login: () => void;
  loginDev: () => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
};

const defaultValue: AuthContextType = {
  user: null,
  loading: false,
  login: () => {},
  loginDev: async () => {},
  logout: async () => {},
  isAuthenticated: false,
};

const AuthContext = createContext<AuthContextType>(defaultValue);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <AuthContext.Provider value={defaultValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  return useContext(AuthContext);
}

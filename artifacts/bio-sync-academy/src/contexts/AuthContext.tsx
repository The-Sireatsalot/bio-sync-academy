import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { useUser, useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../lib/api";

type User = {
  id: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  plan: "free" | "pro" | "pro_plus" | "max";
  avatar: string | null;
  identityRecovery?: {
    status: "recovery_required";
    candidateUserIds: string[];
    candidateCount: number;
  };
};
type AuthContextType = {
  user: User | null;
  loading: boolean;
  login: () => void;
  loginDev: () => Promise<void>;
  logout: () => Promise<void>;
  isSigningOut: boolean;
  authError: string | null;
  retryAuthentication: () => void;
  refreshAuthenticatedUser: () => Promise<void>;
  isAuthenticated: boolean;
  providerPresent: boolean;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { user: clerkUser, isLoaded } = useUser();
  const { signOut } = useClerk();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const requestSequence = useRef(0);
  const previousIdentity = useRef<string | null | undefined>(undefined);

  // Session-based user for Dev Login fallback
  const [sessionUser, setSessionUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [serverPlan, setServerPlan] = useState<User["plan"] | null>(null);
  const [identityRecovery, setIdentityRecovery] = useState<User["identityRecovery"]>();
  const [serverUser, setServerUser] = useState<User | null>(null);
  const [serverLoading, setServerLoading] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authenticationAttempt, setAuthenticationAttempt] = useState(0);

  useEffect(() => {
    if (!isLoaded) return;
    const sequence = ++requestSequence.current;
    const clerkUserId = clerkUser?.id ?? null;
    if (
      previousIdentity.current !== undefined &&
      previousIdentity.current !== clerkUserId
    ) {
      queryClient.clear();
    }
    previousIdentity.current = clerkUserId;

    // Clear any previous user's server plan on every identity transition.
    setServerPlan(null);
    setIdentityRecovery(undefined);
    setServerUser(null);
    setSessionUser(null);
    setAuthError(null);
    if (clerkUser) {
      // A Clerk session is not settled until the API recognizes the same user.
      setSessionLoading(false);
      setServerLoading(true);

      // Plan is server-authoritative (Stripe subscription + owner overrides).
      // Clerk publicMetadata can be stale, so fetch the real plan from the API.
      // Bind the response to the user id that initiated it so an in-flight
      // request for a previous user can never overwrite the current one.
      const requestedFor = clerkUser.id;
      void (async () => {
        // Dev Login uses both a local bearer token and an Express cookie.
        // Destroy both before accepting this Clerk identity so neither can
        // reappear as a fallback after account switching or sign-out.
        try {
          await api.auth.logout();
        } catch {
          // Verification below will surface an unavailable server.
        } finally {
          api.auth.clearLocalSession();
        }
        if (sequence !== requestSequence.current) return;

        const retryDelays = [0, 150, 350, 750];
        for (const delay of retryDelays) {
          if (delay > 0) await new Promise(resolve => window.setTimeout(resolve, delay));
          if (sequence !== requestSequence.current) return;
          try {
            const data = await api.auth.me();
            if (sequence !== requestSequence.current) return;
            if (data?.id === requestedFor) {
              if (data.plan) setServerPlan(data.plan);
              setIdentityRecovery(data.identityRecovery);
              setServerUser(data);
              setServerLoading(false);

              // Account-scoped mutations must wait until the API and Clerk agree
              // on the same identity.
              const code = localStorage.getItem("referral_code");
              const expiry = localStorage.getItem("referral_code_expiry");
              if (code && expiry && Date.now() < parseInt(expiry, 10)) {
                api.affiliates.attribute(code).catch(() => {});
              }

              const pendingShareToken = localStorage.getItem("pending_pathway_share_token");
              const pendingShareExpiry = localStorage.getItem("pending_pathway_share_token_expiry");
              if (pendingShareToken && pendingShareExpiry && Date.now() < parseInt(pendingShareExpiry, 10)) {
                localStorage.removeItem("pending_pathway_share_token");
                localStorage.removeItem("pending_pathway_share_token_expiry");
                api.pathways.saveShared(pendingShareToken)
                  .then((saved) => {
                    if (!saved.alreadyOwned) {
                      toast.success("Pathway saved to your account!");
                      navigate(`/pathways/${saved.pathwayId}`);
                    }
                  })
                  .catch(() => {});
              }
              return;
            }
          } catch {
            // Clerk's browser session can settle before its cookie is recognized
            // by the API. Retry briefly while this remains the active candidate.
          }
        }
        if (sequence === requestSequence.current) {
          setServerUser(null);
          setServerLoading(false);
          setAuthError("We couldn't verify this account with the server. Retry, or sign out and choose another account.");
        }
      })();

      return;
    }
    // No Clerk user — check for dev session login
    setServerLoading(false);
    setSessionLoading(true);
    api.auth.me()
      .then(data => {
        if (sequence === requestSequence.current) setSessionUser(data);
      })
      .catch(() => {
        if (sequence === requestSequence.current) setSessionUser(null);
      })
      .finally(() => {
        if (sequence === requestSequence.current) setSessionLoading(false);
      });
  }, [authenticationAttempt, isLoaded, clerkUser?.id, queryClient]);

  // Map Clerk user to our User type
  const clerkIdentitySettled = !!clerkUser && serverUser?.id === clerkUser.id;
  const user: User | null = clerkIdentitySettled && clerkUser && serverUser
    ? {
        id: serverUser.id,
        name:
          clerkUser.fullName ||
          (clerkUser.primaryEmailAddress?.verification?.status === "verified"
            ? clerkUser.primaryEmailAddress.emailAddress
            : "") ||
          "User",
        email: serverUser.email || clerkUser.primaryEmailAddress?.emailAddress || "",
        emailVerified:
          clerkUser.primaryEmailAddress?.verification?.status === "verified"
            ? true
            : clerkUser.primaryEmailAddress?.verification?.status === "unverified"
              ? false
              : undefined,
        plan: serverPlan ?? serverUser.plan,
        avatar: clerkUser.imageUrl || serverUser.avatar,
         identityRecovery,
      }
    : sessionUser;

  const loading = !isLoaded
    || sessionLoading
    || serverLoading
    || (!!clerkUser && !clerkIdentitySettled && !authError);

  const login = () => {
    navigate("/sign-in");
  };

  const loginDev = async () => {
    await api.auth.loginDev();
    const data = await api.auth.me();
    setSessionUser(data);
  };

  const logout = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      if (clerkUser) {
        await api.auth.logout();
        await signOut();
      } else if (sessionUser) {
        await api.auth.logout();
      }
      ++requestSequence.current;
      setServerUser(null);
      setSessionUser(null);
      setServerPlan(null);
      setIdentityRecovery(undefined);
      setAuthError(null);
      api.auth.clearLocalSession();
      queryClient.clear();
      navigate("/", { replace: true });
    } catch (error) {
      toast.error("We couldn't sign you out. Check your connection and try again.");
      throw error;
    } finally {
      setIsSigningOut(false);
    }
  };

  const retryAuthentication = () => {
    if (clerkUser && !serverLoading) setAuthenticationAttempt(attempt => attempt + 1);
  };

  const refreshAuthenticatedUser = useCallback(async () => {
    const data = await api.auth.me();
    if (clerkUser) {
      if (data?.id !== clerkUser.id) {
        throw new Error("Authenticated account did not match the server response");
      }
      setServerPlan(data.plan);
      setIdentityRecovery(data.identityRecovery);
      setServerUser(data);
    } else {
      setSessionUser(data);
    }
  }, [clerkUser?.id]);

  return (
    <AuthContext.Provider value={{ user, loading, login, loginDev, logout, isSigningOut, authError, retryAuthentication, refreshAuthenticatedUser, isAuthenticated: !!user, providerPresent: true }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

/** Used by app-wide providers that also render in isolated unit tests. */
export function useOptionalAuth() {
  return useContext(AuthContext) ?? {
    user: null,
    loading: false,
    login: () => {},
    loginDev: async () => {},
    logout: async () => {},
    isSigningOut: false,
    authError: null,
    retryAuthentication: () => {},
    refreshAuthenticatedUser: async () => {},
    isAuthenticated: false,
    providerPresent: false,
  };
}

import { useState } from "react";
import { useUser } from "@clerk/react";
import { useLocation, useNavigate } from "react-router-dom";
import PageMeta from "../components/PageMeta";
import { SignIn } from "@clerk/react";
import { useAuth } from "../contexts/AuthContext";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function SignInPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isLoaded, isSignedIn, user } = useUser();
  const { logout, isSigningOut, authError, retryAuthentication } = useAuth();
  const [switchError, setSwitchError] = useState<string | null>(null);
  // If we were redirected here by RequireAuth, location.state.from holds the
  // original path the user tried to reach. Pass it as forceRedirectUrl so
  // Clerk sends them there after a successful sign-in.
  const from = (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
  const returnTo = from?.pathname
    ? `${basePath}${from.pathname}${from.search ?? ""}${from.hash ?? ""}`
    : undefined;

  const switchAccount = async () => {
    setSwitchError(null);
    try {
      await logout();
    } catch {
      setSwitchError("Your current account is still active. Check your connection, then try again.");
    }
  };

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-[#070B14] flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1B2331] border-t-[#D1A84B]" />
      </div>
    );
  }

  if (isSignedIn) {
    const activeEmail = user.primaryEmailAddress?.emailAddress ?? "this account";

    return (
      <div className="min-h-screen bg-[#070B14] flex flex-col items-center justify-center px-4 py-12">
        <PageMeta
          title="Switch Account — Bio-Sync Academy"
          description="Continue with your current Bio-Sync Academy account or sign in with another account."
          path="/sign-in"
          noIndex={true}
        />
        <div className="w-full max-w-md rounded-2xl border border-[#1B2331] bg-[#0D1422] p-8 shadow-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#D1A84B]">
            Account already active
          </p>
          <h1 className="mt-3 text-2xl font-bold text-white">Choose which account to use</h1>
          <p className="mt-3 text-sm leading-6 text-[#8A9BB0]">
            You are currently signed in as <span className="font-semibold text-white">{activeEmail}</span>.
          </p>
          <div className="mt-7 grid gap-3">
            {authError && (
              <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm leading-6 text-red-300">
                <p>{authError}</p>
                <button
                  type="button"
                  onClick={retryAuthentication}
                  className="mt-2 font-semibold text-white underline underline-offset-4"
                >
                  Retry account verification
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={switchAccount}
              disabled={isSigningOut}
              className="rounded-xl bg-[#D1A84B] px-5 py-3 font-semibold text-[#070B14] transition-colors hover:bg-[#B8912F] disabled:cursor-wait disabled:opacity-60"
            >
              {isSigningOut ? "Signing out…" : "Sign out and use another account"}
            </button>
            <button
              type="button"
              onClick={() => navigate(returnTo || "/dashboard")}
              className="rounded-xl border border-[#1B2331] px-5 py-3 font-semibold text-white transition-colors hover:bg-[#1B2331]/60"
            >
              Continue with this account
            </button>
          </div>
          {switchError && (
            <p role="alert" className="mt-4 text-sm leading-6 text-red-400">{switchError}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070B14] flex flex-col items-center justify-center px-4 py-12">
      <PageMeta
        title="Sign In — Bio-Sync Academy"
        description="Sign in to your Bio-Sync Academy account."
        path="/sign-in"
        noIndex={true}
      />
      <SignIn
        routing="path"
        path={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
        forceRedirectUrl={returnTo}
        fallbackRedirectUrl={`${basePath}/dashboard`}
      />
    </div>
  );
}

import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Sparkles, Brain, BookOpen, HelpCircle, X, ArrowRight } from "lucide-react";

// Routes where the gate is completely disabled (auth happens here).
const EXISTING_EXEMPT_PATHS = ["/sign-in", "/sign-up", "/pricing", "/privacy", "/terms", "/refund"];

export function isLoginGateExemptPath(pathname: string): boolean {
  const isExistingExemptPath = EXISTING_EXEMPT_PATHS.some(
    path => pathname === path || pathname.startsWith(`${path}/`),
  );
  // The public storefront is deliberately an exact-path exception. In particular,
  // /models/* and similarly prefixed paths do not inherit guest access.
  return isExistingExemptPath || pathname === "/models";
}

const PERKS = [
  { icon: Brain,       label: "MAIA AI nursing tutor",       sub: "Ask anything, get step-by-step teaching" },
  { icon: HelpCircle,  label: "4,500+ NCLEX practice questions", sub: "Adaptive, categorised, with rationales" },
  { icon: BookOpen,    label: "Cheat sheets & practice questions",  sub: "Review high-yield topics and practice NCLEX questions" },
  { icon: Sparkles,    label: "134K+ FDA drug cards",         sub: "High-yield nursing considerations" },
];

/** Match the existing /models exception without URL-normalizing alternate paths into it. */
export function isExactModelsLink(href: string, baseUrl: string): boolean {
  try {
    const destination = new URL(href, baseUrl);
    const base = new URL(baseUrl);
    const rawPath = href.split(/[?#]/, 1)[0].replace(/^(?:https?:)?\/\/[^/]*/i, "");
    return destination.origin === base.origin
      && !destination.username && !destination.password
      && destination.pathname === "/models"
      && (rawPath === "/models" || rawPath === "models");
  } catch {
    return false;
  }
}

export default function LoginGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, authError, retryAuthentication, logout, isSigningOut } = useAuth();
  const location = useLocation();
  const [show, setShow] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  const isExemptPath = isLoginGateExemptPath(location.pathname);

  useEffect(() => {
    // Close modal if they sign in
    if (isAuthenticated) setShow(false);
  }, [isAuthenticated]);

  useEffect(() => {
    // Close modal when navigating to exempt paths (e.g. user clicked sign-in link)
    if (isExemptPath) setShow(false);
  }, [isExemptPath]);

  useEffect(() => {
    if (loading || isAuthenticated || isExemptPath) return;

    const handleClick = (e: MouseEvent) => {
      // Let clicks inside the modal through untouched
      if (modalRef.current?.contains(e.target as Node)) return;

      // Let clicks that navigate to sign-in/sign-up/pricing through
      const anchor = (e.target as HTMLElement).closest("a");
      if (anchor) {
        const href = anchor.getAttribute("href") ?? "";
        if (isExactModelsLink(href, window.location.href)) return;
        if (
          href.includes("sign-in") ||
          href.includes("sign-up") ||
          href.includes("pricing") ||
          href.includes("privacy") ||
          href.includes("terms")
        ) return;
      }

      // Block the click and show the gate
      e.preventDefault();
      e.stopPropagation();
      setShow(true);
    };

    // Capture phase so we always win against React's bubble-phase handlers.
    // IMPORTANT: this listener is only registered when !isAuthenticated (see
    // the guard above). The MAIA floating bubble relies on this — for signed-in
    // users its onClick toggle must never be intercepted, regardless of
    // streaming state. Don't widen this listener's conditions without checking
    // MaiaFloatingWindow's bubble button.
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [loading, isAuthenticated, isExemptPath]);

  if (loading && !isExemptPath) {
    return (
      <div className="min-h-screen bg-[#070B14] flex flex-col items-center justify-center gap-4 px-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1B2331] border-t-[#D1A84B]" />
        <p className="text-sm text-[#8A9BB0]">Verifying your account…</p>
      </div>
    );
  }

  if (authError && !isExemptPath) {
    return (
      <div className="min-h-screen bg-[#070B14] flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-red-500/30 bg-[#0D1422] p-8 text-center shadow-2xl">
          <h1 className="text-xl font-bold text-white">Account verification failed</h1>
          <p role="alert" className="mt-3 text-sm leading-6 text-[#8A9BB0]">{authError}</p>
          <div className="mt-6 grid gap-3">
            <button
              type="button"
              onClick={retryAuthentication}
              className="rounded-xl bg-[#D1A84B] px-5 py-3 font-semibold text-[#070B14] hover:bg-[#B8912F]"
            >
              Retry account verification
            </button>
            <button
              type="button"
              disabled={isSigningOut}
              onClick={() => void logout().catch(() => {})}
              className="rounded-xl border border-[#1B2331] px-5 py-3 font-semibold text-white hover:bg-[#1B2331]/60 disabled:cursor-wait disabled:opacity-60"
            >
              {isSigningOut ? "Signing out…" : "Sign out and choose another account"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {children}

      {show && !isAuthenticated && !loading && (
        <div
          className="fixed inset-0 z-[9998] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200"
          // Clicking the backdrop also counts as a "click on the site" — keep modal open
          onClick={e => { e.stopPropagation(); }}
        >
          <div
            ref={modalRef}
            className="relative w-full sm:max-w-md bg-[#0D1422] border-t sm:border border-[#1B2331] sm:rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-300"
            onClick={e => e.stopPropagation()}
          >
            {/* Gold accent bar */}
            <div className="h-1 w-full bg-gradient-to-r from-[#D1A84B] via-[#e0c876] to-[#D1A84B]" />

            {/* Dismiss — closes this instance, reappears on next click */}
            <button
              onClick={() => setShow(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#8A9BB0] hover:text-white hover:bg-[#1B2331] transition-colors"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-[#D1A84B]/15 border border-[#D1A84B]/30 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-[#D1A84B]" />
                </div>
                <div>
                  <h2 className="text-white font-bold text-lg leading-tight">Create a free account</h2>
                  <p className="text-[#8A9BB0] text-sm">45 credits included — no card needed</p>
                </div>
              </div>

              <ul className="space-y-3 mb-6">
                {PERKS.map(({ icon: Icon, label, sub }) => (
                  <li key={label} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#1B2331] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-[#D1A84B]" />
                    </div>
                    <div>
                      <p className="text-white text-sm font-medium leading-snug">{label}</p>
                      <p className="text-[#8A9BB0] text-xs leading-snug">{sub}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col gap-3">
                <Link
                  to="/sign-up"
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-semibold text-sm transition-colors"
                >
                  Get started free <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/sign-in"
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#1B2331] hover:bg-[#263041] text-white font-medium text-sm transition-colors"
                >
                  I already have an account
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

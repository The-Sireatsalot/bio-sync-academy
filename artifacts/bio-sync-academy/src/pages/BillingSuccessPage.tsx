import PageMeta from "../components/PageMeta";
import { CheckCircle2, ArrowRight, Calendar, Loader2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { CONTACT_HREF } from "../lib/contact";

function formatDate(iso: string) {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

type ActivationState =
  | { status: "pending" }
  | { status: "activating" }
  | { status: "success"; plan: string; creditsGranted: number; alreadyActivated: boolean };

export default function BillingSuccessPage() {
  const { refreshAuthenticatedUser } = useAuth();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const billing = params.get("billing");
  const expiryRaw = params.get("expiry");
  const sessionId = params.get("session_id");

  const isSemester = billing === "semester";
  const expiryDate = expiryRaw ? formatDate(expiryRaw) : null;

  const [activation, setActivation] = useState<ActivationState>(
    sessionId ? { status: "activating" } : { status: "pending" },
  );

  useEffect(() => {
    window.scrollTo(0, 0);

    if (!sessionId) {
      setActivation({ status: "pending" });
      return;
    }

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;
    setActivation({ status: "activating" });

    async function confirmCheckout(attempt = 1) {
      request = new AbortController();
      const timeout = setTimeout(() => request?.abort(), 15_000);
      try {
        const data = await api.stripe.confirmCheckout(sessionId!, request.signal);
        if (cancelled) return;
        if (!data.plan || !Number.isFinite(data.creditsGranted) || typeof data.alreadyActivated !== "boolean") {
          throw new Error("Confirmation is not available yet");
        }
        setActivation({
          status: "success",
          plan: data.plan,
          creditsGranted: data.creditsGranted,
          alreadyActivated: data.alreadyActivated,
        });
        void refreshAuthenticatedUser().catch(() => {});
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: ["credits-balance"] }),
          queryClient.invalidateQueries({ queryKey: ["stripe-subscription"] }),
        ]).catch(() => {});
      } catch {
        if (cancelled) return;
        if (attempt < 4) {
          retryTimer = setTimeout(() => void confirmCheckout(attempt + 1), 1_500);
        } else {
          setActivation({ status: "pending" });
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    confirmCheckout();
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      request?.abort();
    };
  }, [sessionId, refreshAuthenticatedUser, queryClient]);

  const confirmed = activation.status === "success";

  return (
    <div className="max-w-lg mx-auto px-4 py-20 text-center w-full">
      <PageMeta
        title={confirmed ? "Subscription Activated — Bio-Sync Academy" : "Checkout Confirmation — Bio-Sync Academy"}
        description={confirmed ? "Your Bio-Sync Academy subscription is now active." : "Check the status of your subscription checkout."}
        path="/billing/success"
        noIndex={true}
      />
      <div className="w-20 h-20 bg-green-500/10 border border-green-500/30 rounded-full flex items-center justify-center mx-auto mb-6">
        {confirmed ? <CheckCircle2 className="w-10 h-10 text-green-400" /> : <Loader2 className={`w-10 h-10 text-[#D1A84B] ${activation.status === "activating" ? "animate-spin" : ""}`} />}
      </div>

      <h1 className="text-3xl font-bold text-white mb-3">
        {confirmed ? "You're all set!" : activation.status === "activating" ? "Confirming your subscription…" : "Confirmation pending"}
      </h1>
      {activation.status === "success" && <p className="text-[#8A9BB0] mb-2">
        Welcome to <span className="text-white font-semibold">{activation.plan}</span>.{" "}
        {isSemester ? "Your semester access is now active." : "Your subscription is now active."}
      </p>}

      {confirmed && isSemester && expiryDate && (
        <div className="flex items-center justify-center gap-2 bg-[#D1A84B]/10 border border-[#D1A84B]/30 rounded-xl px-4 py-3 mb-4 mx-auto max-w-xs">
          <Calendar className="w-4 h-4 text-[#D1A84B] shrink-0" />
          <span className="text-[#D1A84B] text-sm font-medium">
            Access until {expiryDate}
          </span>
        </div>
      )}

      {/* Activation status */}
      {activation.status === "activating" && (
        <div className="flex items-center justify-center gap-2 text-[#8A9BB0] text-sm mb-4">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Activating your plan…</span>
        </div>
      )}

      {activation.status === "success" && !activation.alreadyActivated && activation.creditsGranted > 0 && (
        <div className="bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 mb-4 mx-auto max-w-xs">
          <p className="text-green-400 text-sm font-medium">
            {activation.creditsGranted} credits added to your account
          </p>
        </div>
      )}

      {activation.status === "pending" && (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl px-4 py-3 mb-4 mx-auto max-w-xs">
          <p className="text-yellow-400 text-sm">
            We couldn’t confirm activation yet. Check your account or use Contact if this continues. Please don’t start another subscription checkout.
          </p>
        </div>
      )}

      <p className="text-[#8A9BB0] text-sm mb-10">
        You can review your subscription and any available invoices in your account.
      </p>
      {activation.status === "pending" && <a href={CONTACT_HREF} className="inline-block text-[#D1A84B] underline mb-6">Contact</a>}

      <div className="space-y-3">
        <Link
          to="/nclex"
          className="flex items-center justify-center gap-2 w-full bg-[#D1A84B] hover:bg-[#b8923d] text-white py-3.5 rounded-full font-bold transition-colors"
        >
          Start Practicing NCLEX <ArrowRight className="w-4 h-4" />
        </Link>
        <Link
          to="/pharmacology"
          className="flex items-center justify-center gap-2 w-full bg-[#0D1422] border border-[#1B2331] hover:border-[#D1A84B]/40 text-white py-3.5 rounded-full font-medium transition-colors"
        >
          Explore Pathways
        </Link>
        <Link
          to="/account"
          className="text-[#8A9BB0] hover:text-white text-sm transition-colors"
        >
          Manage subscriptions and invoices →
        </Link>
      </div>
    </div>
  );
}

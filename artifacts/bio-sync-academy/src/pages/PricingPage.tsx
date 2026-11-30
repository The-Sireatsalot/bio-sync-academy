import PageMeta from "../components/PageMeta";
import { useState } from "react";
import { CheckCircle2, Zap, Crown, Star, Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { usePathwaysAvailability } from "../lib/pathwayVisibility";

const FREE_MONTHLY = 45;
const FREE_TIER: TierData = {
  id: "free", name: "Free", monthly: { price: 0, priceId: null },
  freeCreditsPerMonth: FREE_MONTHLY, paidCreditsPerMonth: 0, highlighted: false,
  features: [`${FREE_MONTHLY} free credits/month`, "Unlimited NCLEX practice", "Full Drug Index", "Clinical Tools", "Community access"],
};

const TIER_ICONS: Record<string, typeof Star> = {
  Free: Star,
  Pro: Sparkles,
  "Pro Plus": Zap,
  Max: Crown,
};

const TIER_COLORS: Record<string, string> = {
  Free: "text-[#8A9BB0]",
  Pro: "text-purple-400",
  "Pro Plus": "text-[#D1A84B]",
  Max: "text-blue-400",
};

const TIER_BORDER: Record<string, string> = {
  Free: "border-[#1B2331]",
  Pro: "border-purple-500/40",
  "Pro Plus": "border-[#D1A84B]/50",
  Max: "border-blue-500/40",
};

const TIER_CTA_STYLE: Record<string, string> = {
  Free: "bg-[#1B2331] text-[#8A9BB0] hover:bg-[#1B2331]/70",
  Pro: "bg-purple-600 hover:bg-purple-700 text-white",
  "Pro Plus": "bg-[#D1A84B] hover:bg-[#b8923d] text-white",
  Max: "bg-blue-600 hover:bg-blue-700 text-white",
};

const TIER_CTA_LABEL: Record<string, string> = {
  Free: "Get Started Free",
  Pro: "Start Pro",
  "Pro Plus": "Start Pro Plus",
  Max: "Start Max",
};

const CREDIT_PACK_STYLES = [
  { border: "border-[#1B2331]", badge: null },
  { border: "border-[#D1A84B]/40", badge: "Best Value" },
  { border: "border-purple-500/40", badge: null },
  { border: "border-blue-500/40", badge: "Teams" },
];

const ACTION_COSTS = [
  { label: "MAIA message", cost: "1 cr" },
  { label: "Practice deck", cost: "3 cr" },
  { label: "NCLEX generation (10 Qs)", cost: "5 cr" },
  { label: "Pathway generation", cost: "30 cr" },
];

const isPathwayGenerationOrSharingFeature = (feature: string) =>
  /pathways?/i.test(feature) && /(generat|shar|collaborat)/i.test(feature);

interface TierData {
  id: string;
  name: string;
  monthly: { price: number; priceId: string | null };
  freeCreditsPerMonth: number;
  paidCreditsPerMonth: number;
  highlighted: boolean;
  badge?: string;
  features: string[];
}

interface CreditPackData {
  id: string;
  label: string;
  credits: number;
  priceCents: number;
  priceId: string | null;
}

export default function PricingPage() {
  const { isAuthenticated } = useAuth();
  const { canAccessPathways } = usePathwaysAvailability();
  const navigate = useNavigate();
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);

  const pricingQuery = useQuery({
    queryKey: ["pricing"],
    queryFn: () => api.pricing.tiers(),
    staleTime: 5 * 60_000,
  });

  const checkoutMutation = useMutation({
    mutationFn: (priceId: string) => api.stripe.checkout(priceId),
    onSuccess: (data: { url: string }) => {
      if (data?.url) window.location.href = data.url;
    },
    onError: (error: Error) => toast.error(error.message || "Could not start checkout. Please try again."),
    onSettled: () => setSelectedPackId(null),
  });

  const handleSubscribe = (priceId: string | null, tierName: string) => {
    if (tierName === "Free") {
      if (isAuthenticated) navigate("/credits");
      else navigate("/sign-up");
      return;
    }
    if (!priceId) {
      toast.info("This plan is not yet available.");
      return;
    }
    if (!isAuthenticated) {
      navigate("/sign-up");
      return;
    }
    checkoutMutation.mutate(priceId);
  };

  const handleBuyPack = (pack: CreditPackData) => {
    if (!isAuthenticated) { navigate("/sign-up"); return; }
    if (!pack.priceId) { toast.info("This pack is not yet available."); return; }
    setSelectedPackId(pack.id);
    checkoutMutation.mutate(pack.priceId);
  };

  const tiers: TierData[] = pricingQuery.isError ? [FREE_TIER] : pricingQuery.data?.tiers ?? [FREE_TIER];
  const creditPacks: CreditPackData[] = pricingQuery.isError ? [] : pricingQuery.data?.creditPacks ?? [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 w-full">
      <PageMeta
        title="Pricing — Bio-Sync Academy"
        description="Choose a plan that fits your study needs. Get monthly credits for MAIA, NCLEX generation, and pathway creation."
        path="/pricing"
      />

      {/* Header */}
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-white mb-4">Credits-Based Pricing</h1>
        <p className="text-[#8A9BB0] text-lg max-w-2xl mx-auto">
          Every account gets <strong className="text-[#D1A84B]">{FREE_MONTHLY} free credits/month</strong>. Subscribe for larger monthly allotments, or buy credit packs — paid credits never expire.
        </p>
      </div>

      {/* How credits work */}
      <div className="mb-12 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <h2 className="text-lg font-bold text-white mb-4">How Credits Work</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {ACTION_COSTS.filter(item => item.label !== "Pathway generation" || canAccessPathways).map(item => (
            <div key={item.label} className="text-center">
              <div className="text-2xl font-bold text-[#D1A84B] mb-1">{item.cost}</div>
              <div className="text-xs text-[#8A9BB0]">{item.label}</div>
            </div>
          ))}
        </div>
        <p className="text-xs text-[#8A9BB0] text-center mt-4">
          Free credits are spent first, then paid credits. Paid credits never expire.
        </p>
      </div>

      {/* Subscription tiers */}
      {pricingQuery.isError && (
        <div role="alert" className="text-center text-[#D1A84B] mb-6">
          <p>Pricing is temporarily unavailable, please try again.</p>
          <button onClick={() => void pricingQuery.refetch()} className="underline mt-2">Retry pricing</button>
        </div>
      )}
      {pricingQuery.isLoading && <p role="status" className="text-center text-[#8A9BB0] mb-6">Loading pricing…</p>}
      <p className="text-center mb-6">
        <Link to="/account" className="text-[#D1A84B] underline">Manage subscriptions and invoices</Link>
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-14">
        {tiers.map(tier => {
          const Icon = TIER_ICONS[tier.name] ?? Star;
          const color = TIER_COLORS[tier.name] ?? "text-[#8A9BB0]";
          const border = TIER_BORDER[tier.name] ?? "border-[#1B2331]";
          const ctaStyle = TIER_CTA_STYLE[tier.name] ?? "bg-[#1B2331] text-[#8A9BB0]";
          const ctaLabel = TIER_CTA_LABEL[tier.name] ?? "Subscribe";
          const isPending = checkoutMutation.isPending && !selectedPackId;

          return (
            <div
              key={tier.id}
              className={`relative bg-[#0D1422] border-2 ${border} rounded-2xl p-6 flex flex-col ${tier.highlighted ? "ring-2 ring-[#D1A84B]/30" : ""}`}
            >
              {tier.badge && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-[#D1A84B] text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full">
                    {tier.badge}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2 mb-3">
                <Icon className={`w-5 h-5 ${color}`} />
                <span className={`font-bold text-base ${color}`}>{tier.name}</span>
              </div>

              <div className="mb-4">
                {tier.monthly.price === 0 ? (
                  <span className="text-3xl font-bold text-white">Free</span>
                ) : (
                  <>
                    <span className="text-3xl font-bold text-white">${tier.monthly.price}</span>
                    <span className="text-[#8A9BB0] text-sm ml-1">/mo</span>
                  </>
                )}
              </div>

              {tier.paidCreditsPerMonth > 0 && (
                <div className="mb-3 text-sm bg-[#070B14] rounded-lg px-3 py-2 border border-[#1B2331]">
                  <span className={`font-bold ${color}`}>{tier.paidCreditsPerMonth.toLocaleString()} paid cr</span>
                  <span className="text-[#8A9BB0]"> /month</span>
                </div>
              )}

              <ul className="space-y-2 mb-6 flex-1">
                {(tier.features ?? [])
                  .filter(feature => canAccessPathways || !isPathwayGenerationOrSharingFeature(feature))
                  .map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm text-[#8A9BB0]">
                    <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => handleSubscribe(tier.monthly.priceId, tier.name)}
                disabled={isPending}
                className={`w-full py-2.5 rounded-xl font-semibold text-sm transition-colors ${ctaStyle} disabled:opacity-60`}
              >
                {isPending ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : ctaLabel}
              </button>
            </div>
          );
        })}
      </div>

      {/* Credit packs */}
      {creditPacks.length > 0 && <div className="mb-14">
        <h2 className="text-2xl font-bold text-white mb-2 text-center">Credit Packs</h2>
        <p className="text-[#8A9BB0] text-center mb-8">One-time purchase. Paid credits never expire.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {creditPacks.map((pack, i) => {
            const style = CREDIT_PACK_STYLES[i] ?? CREDIT_PACK_STYLES[0];
            const priceDisplay = `$${(pack.priceCents / 100).toFixed(2)}`;
            const perCredit = (pack.priceCents / pack.credits / 100).toFixed(4);
            const isThisPending = checkoutMutation.isPending && selectedPackId === pack.id;
            return (
              <div
                key={pack.id}
                className={`bg-[#0D1422] border-2 ${style.border} rounded-2xl p-6 flex flex-col relative`}
              >
                {style.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-[#D1A84B] text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full">
                      {style.badge}
                    </span>
                  </div>
                )}
                <p className="text-xs font-semibold text-[#8A9BB0] uppercase tracking-wider mb-2">{pack.label}</p>
                <p className="text-3xl font-bold text-white mb-0.5">{pack.credits.toLocaleString()}</p>
                <p className="text-sm text-[#8A9BB0] mb-4">credits</p>
                <p className="text-2xl font-bold text-[#D1A84B] mt-auto">{priceDisplay}</p>
                <p className="text-xs text-[#8A9BB0] mb-4">${perCredit}/credit</p>
                <button
                  onClick={() => handleBuyPack(pack)}
                  disabled={checkoutMutation.isPending}
                  className="w-full py-2.5 bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-60 text-white rounded-xl font-semibold text-sm transition-colors"
                >
                  {isThisPending ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Buy Now"}
                </button>
              </div>
            );
          })}
        </div>
      </div>}

      {/* FAQ / Notes */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <h2 className="text-lg font-bold text-white mb-4">Frequently Asked Questions</h2>
        <div className="space-y-4 text-sm">
          {[
            {
              q: "What's the difference between free and paid credits?",
              a: "Free credits reset every month. Paid credits (from subscriptions or packs) never expire and are always spent after your free credits run out.",
            },
            {
              q: "Can I transfer credits to a teammate?",
              a: "Yes — you can transfer paid credits (minimum 45) to any registered user from the Credits page.",
            },
            {
              q: "What happens if I run out of credits mid-conversation with MAIA?",
              a: "MAIA offers a 5-message grace buffer when your balance hits zero. Grace credits are repaid from your next credit top-up.",
            },
            {
              q: "Do credit packs stack with subscription allotments?",
              a: "Yes. Credits from packs and subscriptions are additive. Your paid balance shows the combined total.",
            },
          ].map(item => (
            <div key={item.q}>
              <p className="font-semibold text-white mb-1">{item.q}</p>
              <p className="text-[#8A9BB0]">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

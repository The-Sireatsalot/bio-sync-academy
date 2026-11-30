import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Zap, ArrowLeft, History, Send, TrendingDown } from "lucide-react";
import PageMeta from "../components/PageMeta";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import { toast } from "sonner";
import { usePathwaysAvailability } from "../lib/pathwayVisibility";

const ACTION_COST_LABELS: Record<string, { label: string; cost: number }> = {
  maia: { label: "MAIA message", cost: 1 },
  practice_deck: { label: "Practice deck", cost: 3 },
  nclex_gen: { label: "NCLEX generation (10 Qs)", cost: 5 },
  pathway_gen: { label: "Study pathway generation", cost: 30 },
};

const CREDIT_PACKS = [
  { id: "starter", label: "Starter", credits: 180, priceDisplay: "$9.99", envKey: "STRIPE_PRICE_PACK_STARTER" },
  { id: "standard", label: "Standard", credits: 450, priceDisplay: "$24.99", envKey: "STRIPE_PRICE_PACK_STANDARD" },
  { id: "power", label: "Power", credits: 1350, priceDisplay: "$49.99", envKey: "STRIPE_PRICE_PACK_POWER" },
  { id: "cohort", label: "Cohort Pack", credits: 10000, priceDisplay: "$299.00", envKey: "STRIPE_PRICE_PACK_COHORT" },
];

function CreditBalanceBar({ free, paid, total }: { free: number; paid: number; total: number }) {
  const freeWidth = total > 0 ? Math.round((free / total) * 100) : 0;
  const paidWidth = total > 0 ? Math.round((paid / total) * 100) : 0;
  return (
    <div className="w-full h-2 rounded-full bg-[#1B2331] overflow-hidden flex">
      <div className="bg-[#D1A84B] h-full transition-all" style={{ width: `${freeWidth}%` }} />
      <div className="bg-purple-500 h-full transition-all" style={{ width: `${paidWidth}%` }} />
    </div>
  );
}

function TransactionBadge({ type }: { type: string }) {
  const map: Record<string, string> = {
    deduction: "text-red-400 bg-red-400/10",
    grace: "text-orange-400 bg-orange-400/10",
    grace_repayment: "text-orange-400 bg-orange-400/10",
    subscription_allotment: "text-green-400 bg-green-400/10",
    pack_purchase: "text-purple-400 bg-purple-400/10",
    initial_free: "text-[#D1A84B] bg-[#D1A84B]/10",
    welcome_bonus: "text-[#D1A84B] bg-[#D1A84B]/10",
    referral_bonus: "text-blue-400 bg-blue-400/10",
    transfer_sent: "text-red-400 bg-red-400/10",
    transfer_received: "text-green-400 bg-green-400/10",
    prorated_upgrade: "text-green-400 bg-green-400/10",
  };
  const cls = map[type] ?? "text-[#8A9BB0] bg-[#1B2331]";
  const label = type.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cls}`}>{label}</span>
  );
}

function formatDate(dt: string | null | undefined): string {
  if (!dt) return "";
  const d = new Date(dt);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function CreditsPage() {
  const { user, isAuthenticated, login } = useAuth();
  const { canAccessPathways } = usePathwaysAvailability();
  const [transferRecipient, setTransferRecipient] = useState("");
  const [transferAmount, setTransferAmount] = useState<number | "">(45);
  const [showTransfer, setShowTransfer] = useState(false);
  const [txPage, setTxPage] = useState(0);
  const TX_LIMIT = 15;

  const balanceQuery = useQuery({
    queryKey: ["credits-balance"],
    queryFn: () => api.credits.balance(),
    enabled: isAuthenticated,
    staleTime: 10_000,
  });

  const txQuery = useQuery({
    queryKey: ["credits-transactions", txPage],
    queryFn: () => api.credits.transactions(TX_LIMIT, txPage * TX_LIMIT),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  const pricingQuery = useQuery({
    queryKey: ["pricing"],
    queryFn: () => api.pricing.tiers(),
    staleTime: 5 * 60_000,
  });

  const checkoutMutation = useMutation({
    mutationFn: (priceId: string) => api.stripe.checkout(priceId),
    onSuccess: (data: { url: string }) => { if (data?.url) window.location.href = data.url; },
    onError: () => toast.error("Could not open checkout. Please try again."),
  });

  const transferMutation = useMutation({
    mutationFn: (params: { recipient: string; amount: number }) =>
      api.credits.transfer(params.recipient, params.amount),
    onSuccess: () => {
      toast.success("Credits transferred successfully.");
      balanceQuery.refetch();
      txQuery.refetch();
      setTransferRecipient("");
      setTransferAmount(45);
      setShowTransfer(false);
    },
    onError: (err: Error) => toast.error(err.message || "Transfer failed."),
  });

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <div className="w-20 h-20 bg-[#1B2331] rounded-full flex items-center justify-center mx-auto mb-6">
          <Zap className="w-10 h-10 text-[#D1A84B]" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-4">Credits</h1>
        <p className="text-[#8A9BB0] mb-8">Log in to see your credit balance and purchase packs.</p>
        <button
          onClick={login}
          className="bg-[#D1A84B] hover:bg-[#b8923d] text-white px-8 py-3 rounded-full font-medium transition-colors"
        >
          Log In
        </button>
      </div>
    );
  }

  const balance = balanceQuery.data;
  const creditPacks = pricingQuery.data?.creditPacks ?? CREDIT_PACKS.map(p => ({
    ...p,
    priceId: null,
  }));
  const txResult = txQuery.data;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Credits — Bio-Sync Academy"
        description="View your credit balance, purchase credit packs, and transfer credits to teammates."
        path="/credits"
        noIndex
      />

      <div className="flex items-center gap-3 mb-8">
        <Link to="/account" className="text-[#8A9BB0] hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-3xl font-bold text-white">Credits</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {/* Balance card */}
        <div className="md:col-span-2 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white">Balance</h2>
            {balance && (
              <span className="text-2xl font-bold text-white">
                {(balance.freeBalance + balance.paidBalance).toLocaleString()} cr
              </span>
            )}
          </div>

          {balance ? (
            <>
              <CreditBalanceBar free={balance.freeBalance} paid={balance.paidBalance} total={balance.freeBalance + balance.paidBalance} />
              <div className="flex items-center gap-6 mt-3 text-sm">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#D1A84B]" />
                  <span className="text-[#8A9BB0]">Free: <strong className="text-white">{balance.freeBalance.toLocaleString()}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                  <span className="text-[#8A9BB0]">Paid: <strong className="text-white">{balance.paidBalance.toLocaleString()}</strong></span>
                </div>
              </div>
              <p className="text-xs text-[#8A9BB0] mt-3">
                Free credits reset monthly. Paid credits never expire.
              </p>
              {balance.graceCreditsUsed > 0 && (
                <div className="mt-3 px-3 py-2 bg-orange-400/10 border border-orange-400/20 rounded-lg text-xs text-orange-400">
                  {balance.graceCreditsUsed} grace credit{balance.graceCreditsUsed > 1 ? "s" : ""} used — repaid from your next top-up.
                </div>
              )}
            </>
          ) : (
            <div className="h-8 bg-[#1B2331] rounded animate-pulse" />
          )}

          <div className="mt-6 pt-5 border-t border-[#1B2331]">
            <button
              onClick={() => setShowTransfer(!showTransfer)}
              className="flex items-center gap-2 text-sm text-[#8A9BB0] hover:text-white transition-colors"
            >
              <Send className="w-4 h-4" />
              Transfer credits to a teammate
            </button>
            {showTransfer && (
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs text-[#8A9BB0] mb-1">Recipient email or username</label>
                  <input
                    type="text"
                    value={transferRecipient}
                    onChange={e => setTransferRecipient(e.target.value)}
                    placeholder="teammate@example.com or @username"
                    className="w-full bg-[#1B2331] border border-[#2D3D54] rounded-lg px-3 py-2 text-sm text-white placeholder-[#4A5568] focus:outline-none focus:border-[#D1A84B]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8A9BB0] mb-1">Amount (multiples of 45, paid credits only)</label>
                  <input
                    type="number"
                    value={transferAmount}
                    onChange={e => setTransferAmount(e.target.value === "" ? "" : parseInt(e.target.value, 10))}
                    min={45}
                    step={45}
                    className="w-full bg-[#1B2331] border border-[#2D3D54] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#D1A84B]"
                  />
                </div>
                {balance && transferAmount && Number(transferAmount) > 0 && (
                  <div className="px-3 py-2 bg-[#070B14] border border-[#1B2331] rounded-lg text-xs text-[#8A9BB0]">
                    Your paid balance after transfer:{" "}
                    <strong className={`${balance.paidBalance - Number(transferAmount) < 0 ? "text-red-400" : "text-white"}`}>
                      {Math.max(0, balance.paidBalance - Number(transferAmount)).toLocaleString()} cr
                    </strong>
                  </div>
                )}
                <button
                  onClick={() => {
                    const r = transferRecipient.replace(/^@/, "");
                    if (!r || !transferAmount) return;
                    transferMutation.mutate({ recipient: r, amount: Number(transferAmount) });
                  }}
                  disabled={transferMutation.isPending || !transferRecipient || !transferAmount}
                  className="px-4 py-2 bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  {transferMutation.isPending ? "Sending..." : "Send Credits"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Action costs */}
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <TrendingDown className="w-4 h-4 text-[#8A9BB0]" />
            <h2 className="text-sm font-bold text-white">Credit Costs</h2>
          </div>
          <div className="space-y-3">
            {Object.entries(ACTION_COST_LABELS)
              .filter(([key]) => key !== "pathway_gen" || canAccessPathways)
              .map(([key, val]) => (
              <div key={key} className="flex items-center justify-between">
                <span className="text-sm text-[#8A9BB0]">{val.label}</span>
                <span className="text-sm font-medium text-white">{val.cost} cr</span>
              </div>
              ))}
          </div>
          <div className="mt-4 pt-4 border-t border-[#1B2331] text-xs text-[#8A9BB0]">
            Free credits are spent first, then paid credits.
          </div>
        </div>
      </div>

      {/* Credit packs */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-8">
        <h2 className="text-lg font-bold text-white mb-5">Buy Credit Packs</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {creditPacks.map((pack: any) => {
            const perCr = pack.priceCents
              ? (pack.priceCents / pack.credits / 100).toFixed(4)
              : null;
            const priceDisplay = pack.priceCents
              ? `$${(pack.priceCents / 100).toFixed(2)}`
              : pack.priceDisplay ?? "";
            return (
              <div
                key={pack.id}
                className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4 flex flex-col"
              >
                <p className="text-xs text-[#8A9BB0] font-medium uppercase tracking-wider mb-1">{pack.label}</p>
                <p className="text-2xl font-bold text-white mb-0.5">{pack.credits.toLocaleString()}</p>
                <p className="text-xs text-[#8A9BB0] mb-3">credits</p>
                <p className="text-lg font-semibold text-[#D1A84B] mt-auto">{priceDisplay}</p>
                {perCr && (
                  <p className="text-xs text-[#8A9BB0] mb-3">${perCr}/credit</p>
                )}
                <button
                  onClick={() => {
                    if (pack.priceId) {
                      checkoutMutation.mutate(pack.priceId);
                    } else {
                      toast.info("This pack is not yet available for purchase.");
                    }
                  }}
                  disabled={checkoutMutation.isPending}
                  className="mt-3 w-full py-2 bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  Buy
                </button>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-[#8A9BB0] mt-4">
          Paid credits don't expire, and used credits are not refundable. Unused credits may be refundable under our{" "}
          <Link to="/refund">Refund Policy</Link>. Credits are bound to your account.{" "}
          <Link to="/pricing" className="text-[#D1A84B] hover:underline">View subscription plans</Link> for monthly allotments.
        </p>
      </div>

      {/* Transaction history */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-5">
          <History className="w-4 h-4 text-[#8A9BB0]" />
          <h2 className="text-lg font-bold text-white">Transaction History</h2>
        </div>
        {txQuery.isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => <div key={i} className="h-10 bg-[#1B2331] rounded-lg animate-pulse" />)}
          </div>
        ) : !txResult?.transactions?.length ? (
          <p className="text-[#8A9BB0] text-sm">No transactions yet.</p>
        ) : (
          <>
            <div className="divide-y divide-[#1B2331]">
              {txResult.transactions.map((tx: any) => (
                <div key={tx.id} className="flex items-center justify-between py-3 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <TransactionBadge type={tx.type} />
                    {tx.action && (
                      <span className="text-xs text-[#8A9BB0] truncate">{tx.action}</span>
                    )}
                  </div>
                  <div className="flex flex-col items-end shrink-0">
                    <span className={`text-sm font-semibold ${tx.amount >= 0 ? "text-green-400" : "text-red-400"}`}>
                      {tx.amount >= 0 ? "+" : ""}{tx.amount.toLocaleString()} cr
                    </span>
                    <span className="text-xs text-[#8A9BB0]">{formatDate(tx.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
            {txResult.total > TX_LIMIT && (
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-[#1B2331]">
                <button
                  onClick={() => setTxPage(p => Math.max(0, p - 1))}
                  disabled={txPage === 0}
                  className="text-sm text-[#8A9BB0] hover:text-white disabled:opacity-30 transition-colors"
                >
                  Previous
                </button>
                <span className="text-xs text-[#8A9BB0]">
                  {txPage * TX_LIMIT + 1}–{Math.min((txPage + 1) * TX_LIMIT, txResult.total)} of {txResult.total}
                </span>
                <button
                  onClick={() => setTxPage(p => p + 1)}
                  disabled={(txPage + 1) * TX_LIMIT >= txResult.total}
                  className="text-sm text-[#8A9BB0] hover:text-white disabled:opacity-30 transition-colors"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

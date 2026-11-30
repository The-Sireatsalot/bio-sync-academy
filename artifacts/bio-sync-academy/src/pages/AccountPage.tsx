import PageMeta from "../components/PageMeta";
import { useAuth } from "../contexts/AuthContext";
import { useUser } from "@clerk/react";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";
import { UserCircle, Mail, Shield, CreditCard, Zap, LogOut, ArrowRight, Gift } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../lib/api";
import { usePathwaysAvailability } from "../lib/pathwayVisibility";

export default function AccountPage() {
  const { user, isAuthenticated, login, logout, refreshAuthenticatedUser } = useAuth();
  const { canAccessPathways } = usePathwaysAvailability();
  const queryClient = useQueryClient();
  const { user: clerkUser } = useUser();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [recoveryPreview, setRecoveryPreview] = useState<Awaited<ReturnType<typeof api.auth.identityRecoveryReport>> | null>(null);

  useEffect(() => {
    setFirstName(clerkUser?.firstName ?? "");
    setLastName(clerkUser?.lastName ?? "");
  }, [clerkUser?.id, clerkUser?.firstName, clerkUser?.lastName]);

  const balanceQuery = useQuery<{ freeBalance: number; paidBalance: number; total: number; tier?: string }>({
    queryKey: ["credits-balance"],
    queryFn: () => api.credits.balance(),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  const stripeSubQuery = useQuery({
    queryKey: ["stripe-subscription"],
    queryFn: () => api.stripe.subscription(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  const affiliateQuery = useQuery<{
    status?: string; referralCode?: string; totalEarned?: number; pendingPayout?: number;
  } | null>({
    queryKey: ["affiliate-me"],
    queryFn: () => api.affiliates.me().catch(() => null),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  const referralCreditsQuery = useQuery<{ total: number }>({
    queryKey: ["referral-credits-earned"],
    queryFn: () => api.credits.transactions(100, 0).then((res: any) => ({
      total: (res.transactions ?? [])
        .filter((t: any) => t.type === "referral_bonus")
        .reduce((sum: number, t: any) => sum + Math.abs(Number(t.amount)), 0),
    })),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshAuthenticatedUser()
      .then(() => Promise.all([
        queryClient.invalidateQueries({ queryKey: ["credits-balance"] }),
        queryClient.invalidateQueries({ queryKey: ["stripe-subscription"] }),
        queryClient.invalidateQueries({ queryKey: ["referral-credits-earned"] }),
      ]))
      .catch(() => {
        // The existing queries still render their last known values; the next
        // normal auth retry will surface a server outage.
      });
  }, [isAuthenticated, refreshAuthenticatedUser, queryClient]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <div className="w-20 h-20 bg-[#1B2331] rounded-full flex items-center justify-center mx-auto mb-6">
          <UserCircle className="w-10 h-10 text-[#8A9BB0]" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-4">Account Access</h1>
        <p className="text-[#8A9BB0] mb-8">Log in to view your account details and subscription status.</p>
        <button
          onClick={login}
          className="bg-[#D1A84B] hover:bg-[#b8923d] text-white px-8 py-3 rounded-full font-medium transition-colors"
        >
          Log In
        </button>
      </div>
    );
  }

  // user.plan from AuthContext is the single source of truth — it comes from
  // /auth/me which does a direct Stripe lookup (not stale Clerk metadata).
  // balance.tier from the credits endpoint is only used for credit counts, not
  // the visible plan name, so the two surfaces always agree.
  const plan = user?.plan || "free";
  const balance = balanceQuery.data;
  const totalCredits = balance ? balance.freeBalance + balance.paidBalance : null;

  const handleManageBilling = async () => {
    try {
      const data = await api.stripe.portal();
      if (data?.url) window.location.href = data.url;
    } catch {
      toast.error("Could not open billing portal. Please try again.");
    }
  };

  const handleSaveProfile = async () => {
    if (!clerkUser) return;
    setSavingProfile(true);
    try {
      await clerkUser.update({
        firstName: firstName.trim() || undefined,
        lastName: lastName.trim() || undefined,
      });
      toast.success("Profile name updated.");
    } catch {
      toast.error("Could not update your profile name. Please try again.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAccountRecovery = async () => {
    setRecovering(true);
    try {
      const preview = await api.auth.identityRecoveryReport();
      setRecoveryPreview(preview);
      if (preview.report.candidates.length === 0) {
        toast.info("No recoverable legacy account data was found for this verified email.");
        return;
      }
      if (!preview.report.safeToRecover) {
        toast.error("Recovery is paused because the inventory contains a billing or identity conflict.");
        return;
      }
      const phrase = preview.confirmationPhrase ?? "RECOVER MY ACCOUNT";
      const entered = window.prompt(
        `Review found ${preview.report.candidates.length} legacy account record(s). Type ${phrase} to move recoverable data to this account.`,
      );
      if (entered !== phrase) return;
      await api.auth.identityRecoveryConfirm(preview.reportId, entered);
      toast.success("Account data recovered. Reloading your account.");
      window.location.reload();
    } catch {
      toast.error("Account recovery could not be completed. Please create a new report and try again.");
    } finally {
      setRecovering(false);
    }
  };

  const PLAN_COLOR: Record<string, string> = {
    free: "text-[#8A9BB0]",
    pro: "text-purple-400",
    pro_plus: "text-[#D1A84B]",
    max: "text-blue-400",
  };
  const PLAN_DISPLAY: Record<string, string> = {
    free: "Free",
    pro: "Pro",
    pro_plus: "Pro Plus",
    max: "Max",
  };
  const planColor = PLAN_COLOR[plan] ?? "text-[#8A9BB0]";
  const planLabel = PLAN_DISPLAY[plan] ?? "Free";

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="My Account — Bio-Sync Academy"
        description="Manage your Bio-Sync Academy account, subscription, and credit balance."
        path="/account"
        noIndex={true}
      />
      <h1 className="text-3xl font-bold text-white mb-8">Account Settings</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left column */}
        <div className="md:col-span-2 space-y-6">
          {/* Profile */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
            <h2 className="text-lg font-bold text-white mb-4">Profile</h2>
            {user?.identityRecovery?.status === "recovery_required" && (
              <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                <p className="text-sm font-semibold text-amber-200">Older account data may belong to this verified email.</p>
                <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
                  We found {user.identityRecovery.candidateCount} legacy Clerk account{user.identityRecovery.candidateCount === 1 ? "" : "s"}.
                  Nothing is merged automatically. Review the dry-run inventory and explicitly confirm recovery.
                </p>
                <button
                  type="button"
                  onClick={handleAccountRecovery}
                  disabled={recovering}
                  className="mt-3 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-[#070B14] hover:bg-amber-400 disabled:opacity-60"
                >
                  {recovering ? "Preparing report…" : "Review and recover account data"}
                </button>
                {recoveryPreview && (
                  <div className="mt-3 space-y-2 text-xs text-amber-100/80">
                    {recoveryPreview.report.candidates.map((candidate) => (
                      <div key={candidate.userId} className="rounded-lg border border-amber-500/20 bg-[#070B14]/40 p-3">
                        <div className="font-mono text-amber-200">{candidate.userId}</div>
                        <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
                          {Object.entries(candidate.rowCounts)
                            .filter(([, count]) => count > 0)
                            .map(([table, count]) => <span key={table}>{table}: {count}</span>)}
                        </div>
                      </div>
                    ))}
                    {recoveryPreview.report.conflicts.length > 0 && (
                      <p className="text-red-300">Recovery is blocked until the reported conflicts are resolved.</p>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="space-y-3">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-[#070B14] border border-[#1B2331]">
                <UserCircle className="w-5 h-5 text-[#8A9BB0]" />
                <div>
                  <div className="text-xs text-[#8A9BB0]">Name</div>
                  <div className="text-white font-medium">{user?.name}</div>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-[#070B14] border border-[#1B2331]">
                <Mail className="w-5 h-5 text-[#8A9BB0]" />
                <div>
                  <div className="text-xs text-[#8A9BB0]">Email</div>
                  <div className="text-white font-medium">{user?.email}</div>
                </div>
              </div>
            </div>
            {clerkUser && (
              <div className="mt-5 rounded-xl border border-[#1B2331] bg-[#070B14] p-4">
                <p className="text-xs text-[#8A9BB0] mb-3">
                  This human name comes from your verified Clerk profile. It is shown throughout Bio-Sync Academy; your email and sign-in identity stay unchanged.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs text-[#8A9BB0]">
                    First name
                    <input
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#1B2331] bg-[#0D1422] px-3 py-2 text-sm text-white outline-none focus:border-[#D1A84B]"
                    />
                  </label>
                  <label className="text-xs text-[#8A9BB0]">
                    Last name
                    <input
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#1B2331] bg-[#0D1422] px-3 py-2 text-sm text-white outline-none focus:border-[#D1A84B]"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  disabled={savingProfile}
                  className="mt-3 rounded-lg border border-[#D1A84B]/50 px-4 py-2 text-sm font-medium text-[#D1A84B] hover:bg-[#D1A84B]/10 disabled:opacity-60"
                >
                  {savingProfile ? "Saving…" : "Save profile name"}
                </button>
              </div>
            )}
          </div>

          {/* Subscription */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
            <h2 className="text-lg font-bold text-white mb-4">Subscription</h2>
            <div className="flex flex-col sm:flex-row items-center justify-between p-5 rounded-xl bg-gradient-to-r from-[#D1A84B]/15 to-[#070B14] border border-[#D1A84B]/30 mb-5">
              <div className="flex items-center gap-3 mb-3 sm:mb-0">
                <Shield className={`w-7 h-7 ${planColor}`} />
                <div>
                  <div className={`text-xs font-bold uppercase tracking-wider mb-0.5 ${planColor}`}>Current Plan</div>
                  <div data-testid="account-current-plan" className="text-2xl font-bold text-white">{planLabel}</div>
                </div>
              </div>
              {plan === "free" ? (
                <Link
                  to="/pricing"
                  className="bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-2 rounded-full font-medium text-sm transition-colors"
                >
                  Upgrade Plan
                </Link>
              ) : (
                <button
                  onClick={handleManageBilling}
                  className="text-[#8A9BB0] hover:text-white underline text-sm transition-colors"
                >
                  Manage Billing
                </button>
              )}
            </div>

            <div className="p-3 bg-[#070B14] border border-[#1B2331] rounded-xl text-sm text-[#8A9BB0]">
              Subscriptions include a monthly paid credit allotment (never expires) plus 45 free credits every month.{" "}
              <Link to="/pricing" className="text-[#D1A84B] hover:underline">View plans →</Link>
            </div>
          </div>

          {/* Credits summary */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-[#D1A84B]" />
                Credits
              </h2>
              <Link to="/credits" className="flex items-center gap-1 text-sm text-[#D1A84B] hover:text-[#b8923d] transition-colors">
                Manage <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {balanceQuery.isLoading ? (
              <div className="h-16 bg-[#1B2331] rounded-lg animate-pulse" />
            ) : balance ? (
              <>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[#8A9BB0] text-sm">Total balance</span>
                  <span className="text-white font-bold text-xl">{totalCredits?.toLocaleString()} cr</span>
                </div>
                <div className="w-full h-2 bg-[#1B2331] rounded-full overflow-hidden flex mb-3">
                  {totalCredits && totalCredits > 0 ? (
                    <>
                      <div className="bg-[#D1A84B] h-full" style={{ width: `${Math.round((balance.freeBalance / totalCredits) * 100)}%` }} />
                      <div className="bg-purple-500 h-full" style={{ width: `${Math.round((balance.paidBalance / totalCredits) * 100)}%` }} />
                    </>
                  ) : (
                    <div className="bg-[#1B2331] h-full w-full" />
                  )}
                </div>
                <div className="flex items-center gap-6 text-xs text-[#8A9BB0]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#D1A84B] inline-block" />
                    Free: {balance.freeBalance.toLocaleString()}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-500 inline-block" />
                    Paid: {balance.paidBalance.toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-[#8A9BB0] mt-2">Free credits reset monthly. Paid credits never expire.</p>
              </>
            ) : (
              <p className="text-[#8A9BB0] text-sm">Unable to load balance.</p>
            )}

            <div className="mt-4 flex gap-3">
              <Link
                to="/credits"
                className="flex-1 text-center py-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white rounded-lg text-sm font-medium transition-colors"
              >
                Buy Credits
              </Link>
              <Link
                to="/pricing"
                className="flex-1 text-center py-2 bg-[#1B2331] hover:bg-[#2D3D54] text-white rounded-lg text-sm font-medium transition-colors"
              >
                View Plans
              </Link>
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Billing */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
            <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#8A9BB0]" />
              Billing
            </h2>
            {plan === "free" && <p className="text-[#8A9BB0] text-sm mb-3">You are on the Free plan.</p>}
              <button
                onClick={handleManageBilling}
                className="w-full py-2 px-3 bg-[#1B2331] hover:bg-[#2D3D54] text-[#8A9BB0] hover:text-white rounded-lg text-sm transition-colors text-left"
              >
                Manage subscriptions and invoices
              </button>
          </div>

          {/* Action costs reference */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
            <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#D1A84B]" />
              Credit Costs
            </h2>
            <div className="space-y-2 text-sm">
              {[
                { label: "MAIA message", cost: "1 cr" },
                { label: "Practice deck", cost: "3 cr" },
                { label: "NCLEX generation", cost: "5 cr" },
                ...(canAccessPathways ? [{ label: "Pathway generation", cost: "30 cr" }] : []),
              ].map(item => (
                <div key={item.label} className="flex justify-between text-[#8A9BB0]">
                  <span>{item.label}</span>
                  <span className="font-medium text-white">{item.cost}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Referral */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
            <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#D1A84B]" />
              Referrals
            </h2>
            {affiliateQuery.data?.referralCode ? (
              <div className="space-y-3">
                <div>
                  <div className="text-xs text-[#8A9BB0] mb-1">Your referral link</div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-xs bg-[#070B14] border border-[#1B2331] rounded px-2 py-1.5 text-[#D1A84B] truncate">
                      {`${window.location.origin}/?ref=${affiliateQuery.data.referralCode}`}
                    </code>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/?ref=${affiliateQuery.data!.referralCode}`);
                        toast.success("Link copied!");
                      }}
                      className="text-xs text-[#8A9BB0] hover:text-white transition-colors shrink-0"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="flex justify-between text-xs text-[#8A9BB0]">
                  <span>Credits earned via referrals</span>
                  <span className="text-white font-semibold">
                    {referralCreditsQuery.data ? `${referralCreditsQuery.data.total.toLocaleString()} cr` : "—"}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#8A9BB0]">
                Become an affiliate to get a referral link and earn 180 credits for each new subscriber you refer.{" "}
                <Link to="/affiliates/apply" className="text-[#D1A84B] hover:underline">Apply →</Link>
              </p>
            )}
          </div>

          {/* Sign out */}
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 bg-[#1B2331] hover:bg-red-500/10 hover:text-red-400 text-white px-4 py-3 rounded-xl transition-colors font-medium border border-transparent hover:border-red-500/20 text-sm"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

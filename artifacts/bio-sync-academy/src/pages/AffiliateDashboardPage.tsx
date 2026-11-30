import PageMeta from "../components/PageMeta";
import { CONTACT_HREF } from "../lib/contact";
import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { Link } from "react-router-dom";
import {
  Link2, Copy, Check, MousePointerClick, Users, DollarSign,
  TrendingUp, Clock, AlertCircle, Loader2, ChevronRight
} from "lucide-react";

interface AffiliateStats {
  clicks: number;
  signups: number;
  activeSubscribers: number;
  totalEarned: string;
  pendingPayout: string;
}

interface MonthlyRow {
  month: string;
  revenue: number;
  commission: number;
  count: number;
}

interface AffiliateData {
  affiliate: {
    id: string;
    name: string;
    email: string;
    socialHandle: string;
    platform: string;
    referralCode: string;
    status: string;
    createdAt: string;
  };
  referralLink: string;
  stats: AffiliateStats;
  monthlyBreakdown: MonthlyRow[];
}

export default function AffiliateDashboardPage() {
  const { user, isAuthenticated } = useAuth();
  const [data, setData] = useState<AffiliateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetch("/api/affiliates/me", { credentials: "include" })
      .then(res => {
        if (res.status === 404) throw new Error("not_found");
        if (!res.ok) throw new Error("error");
        return res.json();
      })
      .then(setData)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  const copyLink = () => {
    if (!data?.referralLink) return;
    navigator.clipboard.writeText(data.referralLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center w-full">
        <AlertCircle className="w-12 h-12 text-[#8A9BB0] mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-3">Sign in required</h1>
        <p className="text-[#8A9BB0] mb-6">Please sign in to view your affiliate dashboard.</p>
        <Link to="/sign-in" className="bg-[#D1A84B] text-white px-6 py-2.5 rounded-full text-sm font-semibold hover:bg-[#b8923d] transition-colors">
          Sign In
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center w-full">
        <Loader2 className="w-8 h-8 text-[#D1A84B] animate-spin mx-auto mb-4" />
        <p className="text-[#8A9BB0]">Loading your dashboard…</p>
      </div>
    );
  }

  if (error === "not_found") {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center w-full">
        <Link2 className="w-12 h-12 text-[#8A9BB0] mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-3">No affiliate profile found</h1>
        <p className="text-[#8A9BB0] mb-6">
          You haven't applied to the affiliate program yet, or your application is still being reviewed.
        </p>
        <Link
          to="/affiliate"
          className="inline-flex items-center gap-2 bg-[#D1A84B] text-white px-6 py-2.5 rounded-full text-sm font-semibold hover:bg-[#b8923d] transition-colors"
        >
          Apply Now <ChevronRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center w-full">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-3">Something went wrong</h1>
        <p className="text-[#8A9BB0]">Could not load your affiliate data. Please try again later.</p>
      </div>
    );
  }

  const { affiliate, referralLink, stats, monthlyBreakdown } = data;

  if (affiliate.status === "pending") {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center w-full">
        <Clock className="w-12 h-12 text-[#D1A84B] mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-3">Application under review</h1>
        <p className="text-[#8A9BB0] mb-2">
          Your affiliate application is currently being reviewed. We'll notify you at{" "}
          <span className="text-white">{affiliate.email}</span> within 2–3 business days.
        </p>
        <p className="text-[#4A5568] text-sm">Applied as: {affiliate.socialHandle} on {affiliate.platform}</p>
      </div>
    );
  }

  if (affiliate.status === "rejected") {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center w-full">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-3">Application not approved</h1>
        <p className="text-[#8A9BB0] mb-6">
          Unfortunately your affiliate application was not approved at this time.
          Please reach out to us if you have questions.
        </p>
        <a href={CONTACT_HREF} className="text-[#D1A84B] hover:underline text-sm">
          Contact us
        </a>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Affiliate Dashboard — Bio-Sync Academy"
        description="Track your referrals, earnings, and affiliate link performance."
        path="/affiliate/dashboard"
        noIndex={true}
      />
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Affiliate Dashboard</h1>
          <p className="text-[#8A9BB0] text-sm mt-1">Welcome back, {affiliate.name}</p>
        </div>
        <div className="bg-green-500/10 border border-green-500/20 px-3 py-1.5 rounded-full text-green-400 text-xs font-medium">
          Approved
        </div>
      </div>

      {/* Referral link */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-8">
        <div className="flex items-center gap-2 mb-3">
          <Link2 className="w-4 h-4 text-[#D1A84B]" />
          <span className="text-white font-semibold text-sm">Your referral link</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex-1 bg-[#1B2331] border border-[#1B2331] rounded-xl px-4 py-2.5 text-[#8A9BB0] text-sm font-mono truncate">
            {referralLink}
          </div>
          <button
            onClick={copyLink}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all shrink-0 ${
              copied
                ? "bg-green-500/10 border border-green-500/20 text-green-400"
                : "bg-[#D1A84B] hover:bg-[#b8923d] text-white"
            }`}
          >
            {copied ? <><Check className="w-4 h-4" /> Copied</> : <><Copy className="w-4 h-4" /> Copy</>}
          </button>
        </div>
        <p className="text-[#4A5568] text-xs mt-2">
          Share this link — anyone who signs up within 30 days will be attributed to you.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { icon: MousePointerClick, label: "Total clicks", value: stats.clicks.toLocaleString(), color: "text-blue-400" },
          { icon: Users, label: "Referred signups", value: stats.signups.toLocaleString(), color: "text-purple-400" },
          { icon: TrendingUp, label: "Active subscribers", value: stats.activeSubscribers.toLocaleString(), color: "text-[#D1A84B]" },
          { icon: DollarSign, label: "Total earned", value: `$${stats.totalEarned}`, color: "text-green-400" },
        ].map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
            <div className={`mb-3 ${color}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div className="text-2xl font-bold text-white mb-1">{value}</div>
            <div className="text-[#8A9BB0] text-xs">{label}</div>
          </div>
        ))}
      </div>

      {/* Pending payout callout */}
      <div className="bg-[#D1A84B]/5 border border-[#D1A84B]/20 rounded-2xl p-5 mb-8 flex items-center justify-between gap-4">
        <div>
          <p className="text-white font-semibold">Pending payout</p>
          <p className="text-[#8A9BB0] text-sm mt-0.5">
            Payouts are processed manually each month via bank transfer or PayPal.
          </p>
        </div>
        <div className="text-2xl font-bold text-[#D1A84B] shrink-0">${stats.pendingPayout}</div>
      </div>

      {/* Monthly breakdown */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#1B2331]">
          <h2 className="text-white font-semibold">Monthly commissions</h2>
        </div>
        {monthlyBreakdown.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Clock className="w-8 h-8 text-[#8A9BB0] mx-auto mb-3 opacity-40" />
            <p className="text-[#8A9BB0] text-sm">No commissions recorded yet.</p>
            <p className="text-[#4A5568] text-xs mt-1">Commissions appear after referred subscribers make their first payment.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1B2331]">
                <th className="text-left text-[#8A9BB0] font-medium px-6 py-3">Month</th>
                <th className="text-left text-[#8A9BB0] font-medium px-4 py-3">Subscribers billed</th>
                <th className="text-left text-[#8A9BB0] font-medium px-4 py-3">Revenue generated</th>
                <th className="text-left text-[#8A9BB0] font-medium px-4 py-3">Your commission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1B2331]">
              {monthlyBreakdown.map(row => (
                <tr key={row.month} className="hover:bg-[#1B2331]/20">
                  <td className="px-6 py-3.5 text-white font-medium">{row.month}</td>
                  <td className="px-4 py-3.5 text-[#8A9BB0]">{row.count}</td>
                  <td className="px-4 py-3.5 text-[#8A9BB0]">${row.revenue.toFixed(2)}</td>
                  <td className="px-4 py-3.5 text-[#D1A84B] font-semibold">${row.commission.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

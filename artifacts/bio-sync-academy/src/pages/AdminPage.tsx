import PageMeta from "../components/PageMeta";
import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Shield, Users, BarChart3, FileText, Settings, AlertTriangle, ShoppingBag,
  BookOpen, CheckCircle2,
  XCircle, Clock, Link2, ChevronDown, ChevronUp, Loader2, RefreshCw,
  AlertOctagon,
} from "lucide-react";
import { isAdminEmail } from "../lib/admin";
import { api, type AdminAnalytics, type AdminContentQueueItem, type AdminDirectorySync, type AdminFeatureStats, type AdminStats } from "../lib/api";
import {
  Bot, Route, Layers, Calculator, ClipboardList, Sparkles, Upload, Zap, Coins,
} from "lucide-react";
import UserActivitySection from "./UserActivitySection";
import ModelOrdersTab from "./ModelOrdersTab";
import ModelInquiriesTab from "./ModelInquiriesTab";

import { areModelInquiriesEnabled } from "../lib/modelShop";

type Tab = "overview" | "analytics" | "content" | "users" | "settings" | "affiliates" | "pathways" | "modelOrders" | "modelInquiries";
const ADMIN_REFRESH_INTERVAL_MS = 60 * 60 * 1000;

type RefreshCallbacks = {
  onFetchSuccess: (section: Tab) => void;
  onFetchError: (section: Tab, error: unknown) => void;
};

interface RealUser {
  id: string;
  email: string | null;
  plan: string;
  verified: boolean;
  createdAt: string | null;
  subscriptionId: string | null;
}

const TIER_COLOR: Record<string, string> = {
  Free: "text-[#8A9BB0]",
  Pro: "text-blue-400",
  "Pro Plus": "text-purple-400",
  Max: "text-[#D1A84B]",
};

function safeUsersError(error: unknown): string {
  const status = (error as { status?: unknown })?.status;
  if (status === 401) {
    return "Your admin session has expired. Sign in again, then retry.";
  }
  if (status === 403) {
    return "You are not authorized to view the user directory. Sign in with an administrator account and retry.";
  }
  return "The user directory is temporarily unavailable. Please retry.";
}

const TABS: { id: Tab; label: string; Icon: typeof Shield }[] = [
  { id: "overview",   label: "Overview",   Icon: Shield },
  { id: "analytics",  label: "Analytics",  Icon: BarChart3 },
  { id: "content",    label: "Content",    Icon: FileText },
  { id: "users",      label: "Users",      Icon: Users },
  { id: "affiliates", label: "Affiliates", Icon: Link2 },
  { id: "pathways",   label: "Pathways",   Icon: BookOpen },
  { id: "modelOrders", label: "Model orders", Icon: ShoppingBag },
  { id: "modelInquiries", label: "Inquiries", Icon: ClipboardList },
  { id: "settings",   label: "Settings",   Icon: Settings },
];

interface AffiliateRow {
  id: string;
  name: string;
  email: string;
  socialHandle: string;
  platform: string;
  referralCode: string;
  status: string;
  clicks: number;
  signups: number;
  activeSubscribers: number;
  totalEarned: string;
  createdAt: string;
}

interface CommissionRow {
  id: string;
  referredUserId: string;
  stripeInvoiceId: string | null;
  revenueAmount: string;
  commissionAmount: string;
  recordedAt: string;
}

interface SyncFailure {
  id: string;
  email: string | null;
  stripeSubscriptionId: string | null;
  clerkSyncFailedAt: string | null;
}

type AiUsageReport = Awaited<ReturnType<typeof api.admin.aiUsage.get>>;

function ClerkSyncFailuresCard({ refreshKey, onFetchSuccess, onFetchError }: { refreshKey: number } & RefreshCallbacks) {
  const [failures, setFailures] = useState<SyncFailure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoaded = useRef(false);
  const [resyncing, setResyncing] = useState<string | null>(null); // email being resynced
  const [resyncResults, setResyncResults] = useState<Record<string, "ok" | "err">>({});

  const load = () => {
    setLoading(true);
    setError(null);
    api.admin.clerkSyncFailures()
      .then(d => {
        setFailures(d.failures);
        setError(null);
        hasLoaded.current = true;
        onFetchSuccess("settings");
      })
      .catch(e => {
        setError(e?.message ?? "Failed to load");
        onFetchError("settings", e);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [refreshKey]);

  const handleResync = async (failure: SyncFailure) => {
    setResyncing(failure.id);
    try {
      await api.admin.fixClerkSyncFailure(failure.id);
      setResyncResults(r => ({ ...r, [failure.id]: "ok" }));
      // Refresh the list after a brief delay so the cleared flag shows
      setTimeout(load, 500);
    } catch {
      setResyncResults(r => ({ ...r, [failure.id]: "err" }));
    } finally {
      setResyncing(null);
    }
  };

  if (loading && !hasLoaded.current) {
    return (
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-5 flex items-center gap-2 text-[#8A9BB0] text-sm">
        <Loader2 className="w-4 h-4 animate-spin" /> Checking for Clerk sync failures…
      </div>
    );
  }

  if (error && !hasLoaded.current) {
    return (
      <div className="bg-[#0D1422] border border-red-500/30 rounded-xl p-5 flex items-start gap-2 text-red-400 text-sm">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
      </div>
    );
  }

  if (failures.length === 0) {
    return (
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-5 flex items-center gap-2 text-sm">
        <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />
        <p className="text-[#8A9BB0]">No Clerk metadata sync failures — all cancellations applied cleanly.</p>
      </div>
    );
  }

  return (
    <div className="bg-[#0D1422] border border-red-500/30 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-red-400" />
          <p className="text-white font-medium text-sm">Clerk Sync Failures</p>
          <span className="bg-red-500/20 text-red-400 text-xs font-medium px-2 py-0.5 rounded-full">{failures.length}</span>
        </div>
        <button
          onClick={load}
          className="text-[#8A9BB0] hover:text-white transition-colors"
          title="Refresh"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="text-[#8A9BB0] text-xs mb-4">
        These users' Clerk plan metadata could not be updated after a subscription change. Their <code className="text-[#D1A84B]">/auth/me</code> fallback may still return their old plan. Re-sync each account to fix.
      </p>
      <div className="space-y-2">
        {failures.map(f => (
          <div key={f.id} className="flex items-center justify-between gap-3 bg-[#070B14] border border-[#1B2331] rounded-lg px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-white text-sm truncate">{f.email ?? <span className="text-[#8A9BB0] italic">no email</span>}</p>
              <p className="text-[#8A9BB0] text-xs mt-0.5">
                Failed {f.clerkSyncFailedAt ? new Date(f.clerkSyncFailedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
              </p>
            </div>
            {resyncResults[f.id] === "ok" ? (
              <span className="flex items-center gap-1 text-green-400 text-xs shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" /> Fixed
              </span>
            ) : resyncResults[f.id] === "err" ? (
              <span className="flex items-center gap-1 text-red-400 text-xs shrink-0">
                <XCircle className="w-3.5 h-3.5" /> Failed
              </span>
            ) : (
              <button
                onClick={() => handleResync(f)}
                disabled={resyncing === f.id}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 text-white text-xs font-medium transition-colors shrink-0"
              >
                {resyncing === f.id
                  ? <Loader2 className="w-3 h-3 animate-spin" />
                  : <RefreshCw className="w-3 h-3" />}
                Re-sync
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ResyncPlanCard() {
  const { refreshAuthenticatedUser } = useAuth();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ plan: string; userId: string; subscriptionId: string; creditsGranted?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const data = await api.admin.syncUserPlan(email.trim());
      setResult(data);
      await refreshAuthenticatedUser().catch(() => {});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["credits-balance"] }),
        queryClient.invalidateQueries({ queryKey: ["stripe-subscription"] }),
      ]);
    } catch (err: any) {
      setError(err?.message ?? "Unexpected error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <RefreshCw className="w-4 h-4 text-[#D1A84B]" />
        <p className="text-white font-medium text-sm">Re-sync User Plan</p>
      </div>
      <p className="text-[#8A9BB0] text-xs mb-4">
        Look up a user's active Stripe subscription and push the correct plan into Clerk. Use this to fix accounts stuck on Free after a webhook gap.
      </p>
      <form onSubmit={handleSync} className="flex gap-2">
        <input
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="user@example.com"
          required
          className="flex-1 bg-[#070B14] border border-[#1B2331] rounded-xl px-4 py-2 text-white text-sm outline-none focus:border-[#D1A84B]/50 placeholder:text-[#8A9BB0]/50"
        />
        <button
          type="submit"
          disabled={loading || !email.trim()}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 text-white text-sm font-medium transition-colors"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Sync
        </button>
      </form>
      {result && (
        <div className="mt-3 flex items-start gap-2 p-3 rounded-lg bg-green-500/10 border border-green-500/20">
          <CheckCircle2 className="w-4 h-4 text-green-400 mt-0.5 shrink-0" />
          <div className="text-xs">
            <p className="text-green-400 font-medium">
              Plan synced to {result.plan}
              {result.creditsGranted != null && (
                <span className="text-green-300">
                  {" "}•{" "}
                  {result.creditsGranted > 0
                    ? `${result.creditsGranted} credits granted`
                    : "0 credits granted — balance already present"}
                </span>
              )}
            </p>
            <p className="text-[#8A9BB0] mt-0.5">
              Applied to user{" "}
              <span className="font-mono text-[#8A9BB0]">{result.userId.slice(0, 12)}…</span>
            </p>
          </div>
        </div>
      )}
      {error && (
        <div className="mt-3 flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/20">
          <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
          <p className="text-xs text-red-400">{error}</p>
        </div>
      )}
    </div>
  );
}

type AnalyticsWindow = "7d" | "30d" | "all";

const FEATURE_META: Array<{ key: keyof AdminAnalytics["features"]; label: string; Icon: typeof Bot; color: string; eventLabel: string }> = [
  { key: "maiaChat",        label: "MAIA Chat",          Icon: Bot,           color: "text-purple-400",  eventLabel: "messages" },
  { key: "pathwayProgress", label: "Pathway Progress",   Icon: Route,         color: "text-[#D1A84B]",   eventLabel: "steps completed (latest completion)" },
  { key: "srsReviews",      label: "Flashcard / SRS",    Icon: Layers,        color: "text-blue-400",    eventLabel: "items reviewed (latest review)" },
  { key: "medMath",         label: "Med Math",           Icon: Calculator,    color: "text-green-400",   eventLabel: "attempts" },
  { key: "quizPractice",    label: "Quiz Practice (Pathways)", Icon: ClipboardList, color: "text-cyan-400", eventLabel: "scored items completed (latest completion)" },
  { key: "nclexGeneration", label: "NCLEX AI Generation",Icon: Sparkles,      color: "text-pink-400",    eventLabel: "questions generated" },
  { key: "fileUploads",     label: "File Uploads",       Icon: Upload,        color: "text-orange-400",  eventLabel: "uploads" },
  { key: "miniQuiz",        label: "Mini Quiz",          Icon: Zap,           color: "text-yellow-400",  eventLabel: "sessions" },
  { key: "creditUsage",     label: "AI Credit Usage",    Icon: Coins,         color: "text-red-400",     eventLabel: "credit spends" },
];

function Sparkline({ buckets, window: win }: { buckets: Array<{ date: string; count: number }>; window: AnalyticsWindow }) {
  const shown = win === "7d" ? buckets.slice(-7) : buckets;
  const max = Math.max(1, ...shown.map(b => b.count));
  return (
    <div className="flex items-end gap-[2px] h-8 mt-3" title="Daily activity">
      {shown.map(b => (
        <div
          key={b.date}
          className="flex-1 rounded-sm bg-[#D1A84B]/60 min-h-[2px]"
          style={{ height: `${Math.max(6, (b.count / max) * 100)}%`, opacity: b.count === 0 ? 0.15 : 1 }}
          title={`${b.date}: ${b.count}`}
        />
      ))}
    </div>
  );
}

function FeatureCard({
  meta, stats, window: win,
}: {
  meta: (typeof FEATURE_META)[number];
  stats: AdminFeatureStats;
  window: AnalyticsWindow;
}) {
  const { Icon } = meta;
  const primary = win === "7d" ? stats.last7Days : win === "30d" ? stats.last30Days : stats.total;
  return (
    <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-9 h-9 rounded-xl bg-[#1B2331] flex items-center justify-center shrink-0 ${meta.color}`}>
          <Icon className="w-4.5 h-4.5 w-[18px] h-[18px]" />
        </div>
        <div className="min-w-0">
          <p className="text-white font-medium text-sm truncate">{meta.label}</p>
          <p className="text-[#8A9BB0] text-xs">{meta.eventLabel}</p>
        </div>
      </div>
      <div className="text-2xl font-bold text-white">{primary.toLocaleString()}</div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-[#8A9BB0]">
        {stats.uniqueUsers != null ? (
          <span><span className="text-white font-medium">{stats.uniqueUsers}</span> unique users</span>
        ) : stats.uniqueConversations != null ? (
          <span><span className="text-white font-medium">{stats.uniqueConversations}</span> unique conversations</span>
        ) : null}
        <span><span className="text-white font-medium">{stats.last7Days}</span> 7d</span>
        <span><span className="text-white font-medium">{stats.last30Days}</span> 30d</span>
        <span><span className="text-white font-medium">{stats.total}</span> all time</span>
        {stats.accuracy != null && (
          <span><span className="text-white font-medium">{stats.accuracy}%</span> accuracy</span>
        )}
      </div>
      <Sparkline buckets={stats.dailyBuckets} window={win} />
      {stats.breakdown && stats.breakdown.length > 0 && (
        <div className="mt-3 pt-3 border-t border-[#1B2331] space-y-1">
          {stats.breakdown.slice(0, 5).map(b => (
            <div key={b.action} className="flex items-center justify-between text-xs">
              <span className="text-[#8A9BB0] capitalize truncate">{b.action.replace(/_/g, " ")}</span>
              <span className="text-white font-medium shrink-0 ml-2">{b.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AnalyticsTab({ refreshKey, onFetchSuccess, onFetchError }: { refreshKey: number } & RefreshCallbacks) {
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [win, setWin] = useState<AnalyticsWindow>("30d");
  const hasLoaded = useRef(false);

  useEffect(() => {
    setLoading(!hasLoaded.current);
    setError(null);
    api.admin.analytics()
      .then(nextData => {
        setData(nextData);
        setError(null);
        hasLoaded.current = true;
        onFetchSuccess("analytics");
      })
      .catch((e: any) => {
        if (!hasLoaded.current) setError(e?.message ?? "Failed to load analytics");
        onFetchError("analytics", e);
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading && !hasLoaded.current) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 text-[#D1A84B] animate-spin" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
        <AlertTriangle className="w-4 h-4 shrink-0" /> {error ?? "Failed to load analytics"}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        {([["7d", "Last 7 days"], ["30d", "Last 30 days"], ["all", "All time"]] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setWin(id)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              win === id
                ? "bg-[#D1A84B] border-[#D1A84B] text-white"
                : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {FEATURE_META.map(meta => (
          <FeatureCard key={meta.key} meta={meta} stats={data.features[meta.key]} window={win} />
        ))}
      </div>
      <UserActivitySection
        refreshKey={refreshKey}
        onFetchSuccess={() => onFetchSuccess("analytics")}
        onFetchError={error => onFetchError("analytics", error)}
      />
    </div>
  );
}

function PathwaysTab({ refreshKey, onFetchSuccess, onFetchError }: { refreshKey: number } & RefreshCallbacks) {
  const [pathways, setPathways] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedPathway, setExpandedPathway] = useState<string | null>(null);
  const [expandedModule, setExpandedModule] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<{ pathwayId: string; moduleId: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const hasLoaded = useRef(false);
  const [form, setForm] = useState({
    type: "quiz", title: "", question: "", options: ["", "", "", ""] as string[],
    correct: 0, explanation: "", content: "", answer: "",
  });

  const reload = () => {
    setLoading(true);
    api.admin.pathwaysList()
      .then((d: any) => {
        setPathways(d.pathways ?? []);
        hasLoaded.current = true;
        onFetchSuccess("pathways");
      })
      .catch((e: unknown) => onFetchError("pathways", e))
      .finally(() => setLoading(false));
  };
  useEffect(() => { reload(); }, [refreshKey]);

  const handleAddStone = async () => {
    if (!addingTo || !form.title.trim()) return;
    setSaving(true);
    try {
      const isMCQ = ["quiz","checkpoint","challenge"].includes(form.type);
      const isTF = form.type === "true_false";
      await api.admin.addStone(addingTo.pathwayId, addingTo.moduleId, {
        type: form.type,
        title: form.title,
        content: form.content || null,
        question: form.question || null,
        options: isMCQ ? form.options.filter(o => o.trim()) : isTF ? ["True","False"] : null,
        correct: (isMCQ || isTF) ? form.correct : null,
        explanation: form.explanation || null,
        metadata: form.type === "fill_blank" && form.answer ? { answer: form.answer } : null,
      });
      setAddingTo(null);
      setForm({ type: "quiz", title: "", question: "", options: ["","","",""], correct: 0, explanation: "", content: "", answer: "" });
      reload();
    } catch { /* silent */ }
    finally { setSaving(false); }
  };

  const handleDelete = async (stepId: string) => {
    setDeletingId(stepId);
    try { await api.admin.deleteStone(stepId); reload(); }
    catch { /* silent */ }
    finally { setDeletingId(null); }
  };

  if (loading && !hasLoaded.current) return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="w-6 h-6 text-[#D1A84B] animate-spin" />
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-4">
        <p className="text-[#8A9BB0] text-sm">{pathways.length} pathway{pathways.length !== 1 ? "s" : ""}</p>
        <button onClick={reload} className="text-xs text-[#8A9BB0] hover:text-white transition-colors">Refresh</button>
      </div>

      {pathways.map((p: any) => (
        <div key={p.id} className="bg-[#0D1422] border border-[#1B2331] rounded-xl overflow-hidden">
          <button
            onClick={() => setExpandedPathway(expandedPathway === p.id ? null : p.id)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#1B2331]/30 transition-colors text-left"
          >
            <div>
              <p className="text-white font-medium text-sm">{p.title}</p>
              <p className="text-[#8A9BB0] text-xs mt-0.5">{p.modules?.length ?? 0} modules · {p.status}</p>
            </div>
            {expandedPathway === p.id ? <ChevronUp className="w-4 h-4 text-[#8A9BB0]" /> : <ChevronDown className="w-4 h-4 text-[#8A9BB0]" />}
          </button>

          {expandedPathway === p.id && (
            <div className="border-t border-[#1B2331] px-5 py-3 space-y-3">
              {(p.modules ?? []).map((m: any) => (
                <div key={m.id} className="border border-[#1B2331] rounded-lg overflow-hidden">
                  <button
                    onClick={() => setExpandedModule(expandedModule === m.id ? null : m.id)}
                    className="w-full flex items-center justify-between px-4 py-3 bg-[#070B14] hover:bg-[#1B2331]/30 transition-colors text-left"
                  >
                    <span className="text-white text-sm font-medium">{m.title}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#8A9BB0] text-xs">{m.steps?.length ?? 0} stones</span>
                      {expandedModule === m.id ? <ChevronUp className="w-3.5 h-3.5 text-[#8A9BB0]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#8A9BB0]" />}
                    </div>
                  </button>

                  {expandedModule === m.id && (
                    <div className="px-4 py-3 space-y-1">
                      {(m.steps ?? []).map((s: any) => (
                        <div key={s.id} className="flex items-center justify-between py-2 border-b border-[#1B2331] last:border-0">
                          <div className="flex items-center gap-2">
                            <span className="text-white text-sm leading-snug">{s.title}</span>
                            <span className="px-1.5 py-0.5 rounded text-xs bg-[#1B2331] text-[#8A9BB0] capitalize">{s.type.replace("_"," ")}</span>
                          </div>
                          <button onClick={() => handleDelete(s.id)} disabled={deletingId === s.id}
                            className="p-1 text-[#8A9BB0] hover:text-red-400 transition-colors disabled:opacity-40">
                            {deletingId === s.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      ))}
                      <button onClick={() => setAddingTo({ pathwayId: p.id, moduleId: m.id })}
                        className="mt-2 flex items-center gap-1.5 text-[#D1A84B] hover:text-[#b8923d] text-xs font-medium transition-colors">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Add Stone
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* Add stone modal */}
      {addingTo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setAddingTo(null)}>
          <div className="bg-[#070B14] border border-[#1B2331] rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-white font-bold">Add Stone</h3>
              <button onClick={() => setAddingTo(null)} className="text-[#8A9BB0] hover:text-white">✕</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-[#8A9BB0] text-xs mb-1 block">Type</label>
                <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                  className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-2.5 text-white text-sm outline-none">
                  {["lesson","quiz","checkpoint","true_false","fill_blank","flashcard","drag_drop","case_study","mnemonic","summary","challenge"].map(t => (
                    <option key={t} value={t}>{t.replace("_"," ")}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[#8A9BB0] text-xs mb-1 block">Title *</label>
                <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="Stone title"
                  className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-[#D1A84B]/40" />
              </div>
              {["lesson","summary","flashcard"].includes(form.type) && (
                <div>
                  <label className="text-[#8A9BB0] text-xs mb-1 block">Content</label>
                  <textarea value={form.content} onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                    rows={3} placeholder="Lesson content or flashcard front"
                    className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-2.5 text-white text-sm outline-none resize-none" />
                </div>
              )}
              {["quiz","checkpoint","true_false","fill_blank","challenge"].includes(form.type) && (
                <div>
                  <label className="text-[#8A9BB0] text-xs mb-1 block">Question *</label>
                  <textarea value={form.question} onChange={e => setForm(f => ({ ...f, question: e.target.value }))}
                    rows={2} placeholder={form.type === "fill_blank" ? "Use ___ for the blank" : "Question text"}
                    className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-2.5 text-white text-sm outline-none resize-none" />
                </div>
              )}
              {form.type === "fill_blank" && (
                <div>
                  <label className="text-[#8A9BB0] text-xs mb-1 block">Correct Answer</label>
                  <input value={form.answer} onChange={e => setForm(f => ({ ...f, answer: e.target.value }))}
                    placeholder="Expected answer"
                    className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-2.5 text-white text-sm outline-none" />
                </div>
              )}
              {["quiz","checkpoint","challenge"].includes(form.type) && form.options.map((opt, oi) => (
                <div key={oi}>
                  <label className="text-[#8A9BB0] text-xs mb-1 block">Option {String.fromCharCode(65+oi)}</label>
                  <div className="flex gap-2">
                    <input value={opt} onChange={e => setForm(f => ({ ...f, options: f.options.map((o,i) => i===oi ? e.target.value : o) }))}
                      placeholder={`Option ${String.fromCharCode(65+oi)}`}
                      className="flex-1 bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-2 text-white text-sm outline-none" />
                    <button onClick={() => setForm(f => ({ ...f, correct: oi }))}
                      className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${form.correct===oi ? "bg-green-500/20 border-green-500/40 text-green-400" : "border-[#1B2331] text-[#8A9BB0] hover:text-white"}`}>
                      ✓
                    </button>
                  </div>
                </div>
              ))}
              {["quiz","checkpoint","challenge","true_false"].includes(form.type) && (
                <div>
                  <label className="text-[#8A9BB0] text-xs mb-1 block">Explanation</label>
                  <textarea value={form.explanation} onChange={e => setForm(f => ({ ...f, explanation: e.target.value }))}
                    rows={2} placeholder="Explanation shown after answering"
                    className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-2.5 text-white text-sm outline-none resize-none" />
                </div>
              )}
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setAddingTo(null)} className="flex-1 py-2.5 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-white text-sm transition-colors">Cancel</button>
              <button onClick={handleAddStone} disabled={saving || !form.title.trim()}
                className="flex-1 py-2.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 text-white font-medium text-sm transition-colors flex items-center justify-center gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {saving ? "Adding…" : "Add Stone"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AffiliatesTab({ refreshKey, onFetchSuccess, onFetchError }: { refreshKey: number } & RefreshCallbacks) {
  const [subview, setSubview] = useState<"applications" | "all">("applications");
  const [affiliates, setAffiliates] = useState<AffiliateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedLedger, setExpandedLedger] = useState<string | null>(null);
  const [ledgerData, setLedgerData] = useState<Record<string, CommissionRow[]>>({});
  const [ledgerLoading, setLedgerLoading] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const hasLoaded = useRef(false);

  useEffect(() => {
    setLoading(true);
    api.affiliates.list()
      .then((data: any) => {
        setAffiliates(data.affiliates || []);
        hasLoaded.current = true;
        onFetchSuccess("affiliates");
      })
      .catch((e: unknown) => onFetchError("affiliates", e))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  const updateStatus = async (id: string, status: "approved" | "rejected") => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/affiliates/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setAffiliates(prev => prev.map(a => a.id === id ? { ...a, status } : a));
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const loadLedger = async (id: string) => {
    if (expandedLedger === id) {
      setExpandedLedger(null);
      return;
    }
    setExpandedLedger(id);
    if (ledgerData[id]) return;
    setLedgerLoading(id);
    try {
      const res = await fetch(`/api/affiliates/${id}/commissions`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json() as { commissions: CommissionRow[] };
        setLedgerData(prev => ({ ...prev, [id]: data.commissions }));
      }
    } finally {
      setLedgerLoading(null);
    }
  };

  const pending = affiliates.filter(a => a.status === "pending");
  const displayList = subview === "applications" ? pending : affiliates;

  const statusBadge = (status: string) => {
    if (status === "approved") return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-500/10 text-green-400 border border-green-500/20">Approved</span>;
    if (status === "rejected") return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20">Rejected</span>;
    return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-[#D1A84B]/10 text-[#D1A84B] border border-[#D1A84B]/20">Pending</span>;
  };

  return (
    <div>
      <PageMeta
        title="Admin — Bio-Sync Academy"
        description="Admin dashboard for Bio-Sync Academy."
        path="/admin"
        noIndex={true}
      />
      <div className="flex items-center gap-2 mb-6">
        {(["applications", "all"] as const).map(v => (
          <button
            key={v}
            onClick={() => setSubview(v)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              subview === v
                ? "bg-[#D1A84B] border-[#D1A84B] text-white"
                : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white"
            }`}
          >
            {v === "applications" ? `Applications (${pending.length})` : `All Affiliates (${affiliates.length})`}
          </button>
        ))}
      </div>

      {loading && !hasLoaded.current ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 text-[#D1A84B] animate-spin" />
        </div>
      ) : displayList.length === 0 ? (
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-12 text-center">
          <Link2 className="w-8 h-8 text-[#8A9BB0] mx-auto mb-3 opacity-40" />
          <p className="text-[#8A9BB0] text-sm">
            {subview === "applications" ? "No pending applications." : "No affiliates yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayList.map(affiliate => (
            <div key={affiliate.id} className="bg-[#0D1422] border border-[#1B2331] rounded-xl overflow-hidden">
              <div className="p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-white font-medium text-sm">{affiliate.name}</span>
                      {statusBadge(affiliate.status)}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#8A9BB0]">
                      <span>{affiliate.email}</span>
                      <span>{affiliate.socialHandle} · {affiliate.platform}</span>
                      <span className="font-mono">/{affiliate.referralCode}</span>
                    </div>
                  </div>

                  {subview === "all" && (
                    <div className="flex items-center gap-4 text-xs text-[#8A9BB0] shrink-0">
                      <div className="text-center">
                        <div className="text-white font-bold text-base">{affiliate.clicks}</div>
                        <div>Clicks</div>
                      </div>
                      <div className="text-center">
                        <div className="text-white font-bold text-base">{affiliate.signups}</div>
                        <div>Signups</div>
                      </div>
                      <div className="text-center">
                        <div className="text-white font-bold text-base">{affiliate.activeSubscribers}</div>
                        <div>Active</div>
                      </div>
                      <div className="text-center">
                        <div className="text-[#D1A84B] font-bold text-base">${affiliate.totalEarned}</div>
                        <div>Earned</div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 shrink-0">
                    {affiliate.status === "pending" && (
                      <>
                        <button
                          onClick={() => updateStatus(affiliate.id, "approved")}
                          disabled={updatingId === affiliate.id}
                          className="flex items-center gap-1 text-green-400 hover:text-green-300 text-xs px-3 py-1.5 bg-green-500/10 hover:bg-green-500/15 rounded-full border border-green-500/20 transition-colors disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => updateStatus(affiliate.id, "rejected")}
                          disabled={updatingId === affiliate.id}
                          className="flex items-center gap-1 text-red-400 hover:text-red-300 text-xs px-3 py-1.5 bg-red-500/10 hover:bg-red-500/15 rounded-full border border-red-500/20 transition-colors disabled:opacity-60"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    {subview === "all" && (
                      <button
                        onClick={() => loadLedger(affiliate.id)}
                        className="flex items-center gap-1 text-[#8A9BB0] hover:text-white text-xs px-3 py-1.5 bg-[#1B2331] rounded-full border border-[#1B2331] transition-colors"
                      >
                        Ledger {expandedLedger === affiliate.id ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {expandedLedger === affiliate.id && subview === "all" && (
                <div className="border-t border-[#1B2331] bg-[#070B14]/50">
                  {ledgerLoading === affiliate.id ? (
                    <div className="py-6 flex justify-center">
                      <Loader2 className="w-5 h-5 text-[#D1A84B] animate-spin" />
                    </div>
                  ) : (ledgerData[affiliate.id] || []).length === 0 ? (
                    <p className="text-center text-[#8A9BB0] text-xs py-6">No commission entries yet.</p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#1B2331]">
                          <th className="text-left text-[#8A9BB0] font-medium px-5 py-2">Date</th>
                          <th className="text-left text-[#8A9BB0] font-medium px-4 py-2">Type</th>
                          <th className="text-left text-[#8A9BB0] font-medium px-4 py-2">Revenue</th>
                          <th className="text-left text-[#8A9BB0] font-medium px-4 py-2">Commission (20%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1B2331]">
                        {(ledgerData[affiliate.id] || []).map(c => (
                          <tr key={c.id}>
                            <td className="px-5 py-2 text-[#8A9BB0]">{new Date(c.recordedAt).toLocaleDateString()}</td>
                            <td className="px-4 py-2 text-[#8A9BB0]">{c.stripeInvoiceId ? "Subscription payment" : "Signup attribution"}</td>
                            <td className="px-4 py-2 text-white">${c.revenueAmount}</td>
                            <td className="px-4 py-2 text-[#D1A84B] font-semibold">${c.commissionAmount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  const { user, isAuthenticated } = useAuth();
  // Clerk exposes an explicit false value for an unconfirmed primary email.
  // Keep the email allowlist shared with the server, but never show a panel
  // that the server will reject for an unverified identity.
  const isAdmin = user?.emailVerified !== false && isAdminEmail(user?.email);
  const [tab, setTab] = useState<Tab>("overview");
  const [refreshKey, setRefreshKey] = useState(0);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [contentFilter, setContentFilter] = useState<"all" | "pending">("pending");
  const [realUsers, setRealUsers] = useState<RealUser[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersIsCapped, setUsersIsCapped] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [directorySync, setDirectorySync] = useState<AdminDirectorySync | null>(null);
  const usersHasLoaded = useRef(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const statsHasLoaded = useRef(false);

  // Settings
  const [settings, setSettings] = useState<Record<string, boolean>>({
    aiEnabled: true,
    aiKillSwitchForcedOff: false,
    maiaEnabled: true,
    communityPosting: true,
    contentDiscovery: true,
    newRegistrations: true,
    maintenanceMode: false,
  });
  const [settingsLoading, setSettingsLoading] = useState(false);
  const settingsHasLoaded = useRef(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [aiUsageDays, setAiUsageDays] = useState<7 | 30 | 90>(30);
  const [includeInternalAiUsage, setIncludeInternalAiUsage] = useState(false);
  const [aiUsageReport, setAiUsageReport] = useState<AiUsageReport | null>(null);
  const [aiUsageLoading, setAiUsageLoading] = useState(false);
  const [aiUsageError, setAiUsageError] = useState<string | null>(null);

  // Content moderation
  const [contentQueue, setContentQueue] = useState<AdminContentQueueItem[]>([]);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const contentHasLoaded = useRef(false);
  const [reviewingContentId, setReviewingContentId] = useState<string | null>(null);
  const verifyingUserIdsRef = useRef(new Set<string>());
  const [verifyingUserIds, setVerifyingUserIds] = useState<Set<string>>(() => new Set());
  const manualRefreshTimeout = useRef<number | null>(null);
  const activeTabRef = useRef(tab);
  activeTabRef.current = tab;

  // Keep live admin data current while the panel is open. The active tab's
  // effect performs the fetch, so this does not create requests for hidden
  // tabs or disturb filters/expanded rows.
  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return;
    const interval = window.setInterval(() => {
      setRefreshKey(key => key + 1);
    }, ADMIN_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [isAuthenticated, isAdmin]);

  useEffect(() => () => {
    if (manualRefreshTimeout.current !== null) {
      window.clearTimeout(manualRefreshTimeout.current);
    }
  }, []);

  const handleFetchSuccess = useCallback((section: Tab) => {
    if (section !== activeTabRef.current) return;
    setLastUpdatedAt(Date.now());
    if (section === "users") setRefreshError(null);
  }, []);

  const handleFetchError = useCallback((section: Tab, error: unknown) => {
    if (section !== activeTabRef.current) return;
    const message = section === "users"
      ? safeUsersError(error)
      : error instanceof Error ? error.message : "Failed to refresh this section";
    setRefreshError(message || "Failed to refresh this section");
  }, []);

  // A new tab view or refresh cycle gets a clean error state. Individual
  // requests report failures below; successful responses update freshness but
  // do not hide a sibling request's failure in the same section.
  useEffect(() => {
    setRefreshError(null);
  }, [tab, refreshKey]);

  useEffect(() => {
    setLastUpdatedAt(null);
  }, [tab]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin || (tab !== "users" && tab !== "overview")) return;
    let cancelled = false;
    setUsersLoading(!usersHasLoaded.current);
    setUsersError(null);
    api.admin.users()
      .then((d: any) => {
        if (cancelled) return;
        setRealUsers(d.users ?? []);
        setUsersTotal(d.total ?? d.users?.length ?? 0);
        setUsersIsCapped(d.isCapped === true);
        setDirectorySync(d.sync ?? null);
        usersHasLoaded.current = true;
        handleFetchSuccess(tab);
      })
      .catch((e: any) => {
        if (cancelled) return;
        setUsersError(safeUsersError(e));
        handleFetchError(tab, e);
      })
      .finally(() => {
        if (!cancelled) setUsersLoading(false);
      });
    return () => { cancelled = true; };
  }, [isAuthenticated, isAdmin, tab, refreshKey, handleFetchSuccess, handleFetchError]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin || tab !== "overview") return;
    let cancelled = false;
    setStatsLoading(!statsHasLoaded.current);
    api.admin.stats()
      .then(nextStats => {
        if (cancelled) return;
        setStats(nextStats);
        if (nextStats.directorySync) setDirectorySync(nextStats.directorySync);
        statsHasLoaded.current = true;
        handleFetchSuccess("overview");
      })
      .catch((e: unknown) => {
        if (!cancelled) handleFetchError("overview", e);
      })
      .finally(() => {
        if (!cancelled) setStatsLoading(false);
      });
    return () => { cancelled = true; };
  }, [isAuthenticated, isAdmin, tab, refreshKey, handleFetchSuccess, handleFetchError]);

  // Load settings on settings tab
  useEffect(() => {
    if (!isAuthenticated || !isAdmin || tab !== "settings") return;
    let cancelled = false;
    setSettingsLoading(!settingsHasLoaded.current);
    api.admin.settings.get()
      .then(d => {
        if (cancelled) return;
        setSettings(d);
        settingsHasLoaded.current = true;
        handleFetchSuccess("settings");
      })
      .catch((e: unknown) => {
        if (!cancelled) handleFetchError("settings", e);
      })
      .finally(() => {
        if (!cancelled) setSettingsLoading(false);
      });
    return () => { cancelled = true; };
  }, [isAuthenticated, isAdmin, tab, refreshKey, handleFetchSuccess, handleFetchError]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin || tab !== "settings") return;
    let cancelled = false;
    setAiUsageLoading(true);
    setAiUsageError(null);
    api.admin.aiUsage.get(aiUsageDays, includeInternalAiUsage)
      .then(report => {
        if (cancelled) return;
        setAiUsageReport(report);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setAiUsageError(error instanceof Error ? error.message : "AI usage report is unavailable.");
      })
      .finally(() => {
        if (!cancelled) setAiUsageLoading(false);
      });
    return () => { cancelled = true; };
  }, [isAuthenticated, isAdmin, tab, refreshKey, aiUsageDays, includeInternalAiUsage]);

  // Load content moderation queue on content tab
  useEffect(() => {
    if (!isAuthenticated || !isAdmin || tab !== "content") return;
    let cancelled = false;
    setContentLoading(!contentHasLoaded.current);
    setContentError(null);
    api.admin.getAdminContentQueue()
      .then(d => {
        if (cancelled) return;
        setContentQueue(d.pathways ?? []);
        contentHasLoaded.current = true;
        handleFetchSuccess("content");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const message = e instanceof Error ? e.message : "Failed to load content queue";
        setContentError(message);
        handleFetchError("content", e);
      })
      .finally(() => {
        if (!cancelled) setContentLoading(false);
      });
    return () => { cancelled = true; };
  }, [isAuthenticated, isAdmin, tab, refreshKey, handleFetchSuccess, handleFetchError]);

  const refreshCurrentTab = () => {
    setManualRefreshing(true);
    setRefreshError(null);
    setRefreshKey(key => key + 1);
    if (manualRefreshTimeout.current !== null) {
      window.clearTimeout(manualRefreshTimeout.current);
    }
    manualRefreshTimeout.current = window.setTimeout(() => setManualRefreshing(false), 800);
  };

  const toggleSetting = async (key: string) => {
    const newVal = !settings[key];
    setSettings(s => ({ ...s, [key]: newVal }));
    setSavingKey(key);
    try {
      const updated = await api.admin.settings.patch({ [key]: newVal });
      setSettings(updated);
    } catch {
      setSettings(s => ({ ...s, [key]: !newVal })); // revert on error
    } finally {
      setSavingKey(null);
    }
  };

  const handleContentReview = async (id: string, action: "approve" | "reject") => {
    setReviewingContentId(id);
    setContentError(null);
    try {
      await api.admin.reviewAdminContent(id, action);
      setContentQueue(items => items.filter(item => item.id !== id));
    } catch (error: any) {
      setContentError(error?.message ?? "Failed to review pathway");
    } finally {
      setReviewingContentId(null);
    }
  };

  const handleVerificationToggle = async (userToUpdate: RealUser) => {
    if (verifyingUserIdsRef.current.has(userToUpdate.id)) return;
    verifyingUserIdsRef.current.add(userToUpdate.id);
    setVerifyingUserIds(current => new Set(current).add(userToUpdate.id));
    setUsersError(null);
    try {
      const { user: updatedUser } = await api.admin.setUserVerified(userToUpdate.id, !userToUpdate.verified);
      setRealUsers(current => current.map(candidate =>
        candidate.id === updatedUser.id
          ? { ...candidate, verified: updatedUser.verified }
          : candidate,
      ));
    } catch (error: any) {
      setUsersError(error?.message ?? "Failed to update verification");
    } finally {
      verifyingUserIdsRef.current.delete(userToUpdate.id);
      setVerifyingUserIds(current => {
        const next = new Set(current);
        next.delete(userToUpdate.id);
        return next;
      });
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <Shield className="w-12 h-12 text-[#8A9BB0] mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-3">Admin Access Required</h1>
        <p className="text-[#8A9BB0]">You must be logged in to access the admin panel.</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-3">Access Denied</h1>
        <p className="text-[#8A9BB0]">You do not have permission to access the admin panel.</p>
        <Link to="/" className="mt-6 inline-block text-[#D1A84B] hover:underline text-sm">Return to Home</Link>
      </div>
    );
  }

  const queueItems = contentFilter === "all"
    ? contentQueue
    : contentQueue.filter(item => item.status === "pending");
  const communityPostNote = stats && !stats.communityPosts.available
    ? stats.communityPosts.reason
    : undefined;
  const overviewCards = [
    {
      label: "Total Users",
      value: statsLoading && !statsHasLoaded.current ? "…" : stats ? stats.totalUsers.toLocaleString() : "Unavailable",
    },
    {
      label: "Paid Users",
      value: statsLoading && !statsHasLoaded.current ? "…" : stats ? stats.paidUsers.toLocaleString() : "Unavailable",
    },
    {
      label: "NCLEX Questions Generated",
      value: statsLoading && !statsHasLoaded.current ? "…" : stats ? stats.nclexQuestionsGenerated.toLocaleString() : "Unavailable",
    },
    {
      label: "Community Posts",
      value: statsLoading && !statsHasLoaded.current
        ? "…"
        : stats?.communityPosts.available
          ? stats.communityPosts.value?.toLocaleString() ?? "Unavailable"
          : "Unavailable",
      note: communityPostNote,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Shield className="w-8 h-8 text-[#D1A84B]" />
        <div className="flex-1">
          <h1 className="text-3xl font-bold text-white">Admin Panel</h1>
          <p className="text-[#8A9BB0] text-sm mt-0.5">Bio-Sync Academy · {user?.email}</p>
          <p className="text-[#8A9BB0] text-xs mt-1" aria-live="polite">
            {lastUpdatedAt === null
              ? "Waiting for the latest data…"
              : `Last updated ${new Date(lastUpdatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}
          </p>
        </div>
        <button
          onClick={refreshCurrentTab}
          disabled={manualRefreshing}
          className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#1B2331] bg-[#0D1422] text-[#8A9BB0] hover:text-white hover:border-[#D1A84B]/40 text-xs font-medium transition-colors disabled:opacity-60"
          title="Refresh current tab"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${manualRefreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {refreshError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 mb-5 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-sm"
        >
          <span className="flex items-center gap-2 text-red-400">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {lastUpdatedAt === null
              ? refreshError ?? "Couldn’t load this section."
              : "Couldn’t refresh this section. Showing the last successful data."}
          </span>
          <button
            onClick={refreshCurrentTab}
            className="flex items-center gap-1.5 text-[#D1A84B] hover:text-white text-xs font-medium transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      {directorySync && directorySync.status !== "ready" && (
        <div
          role="alert"
          className="flex items-start gap-2 mb-5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-sm text-amber-300"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            {directorySync.message ?? "The Clerk user directory is still synchronizing. Some accounts may be missing."}
          </span>
        </div>
      )}

      {/* Tab bar */}
      <div className="flex flex-wrap gap-1 mb-8 bg-[#0D1422] border border-[#1B2331] rounded-xl p-1 w-fit">
        {TABS.filter(t => t.id !== "modelInquiries" || areModelInquiriesEnabled()).map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === id ? "bg-[#D1A84B] text-white" : "text-[#8A9BB0] hover:text-white"
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {/* ── Overview ── */}
      {tab === "overview" && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            {overviewCards.map(s => (
              <div key={s.label} className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 text-center">
                <div className="text-2xl font-bold text-white mb-1">{s.value}</div>
                <div className="text-[#8A9BB0] text-xs">{s.label}</div>
                {s.note && <div className="text-[#8A9BB0]/70 text-[10px] mt-1">{s.note}</div>}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {TABS.filter(t => t.id !== "overview" && (t.id !== "modelInquiries" || areModelInquiriesEnabled())).map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className="bg-[#0D1422] border border-[#1B2331] hover:border-[#D1A84B]/40 rounded-2xl p-6 flex items-start gap-4 transition-colors group text-left"
              >
                <Icon className="w-6 h-6 text-[#D1A84B] mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-white font-semibold group-hover:text-[#D1A84B] transition-colors">{label}</h3>
                  <p className="text-[#8A9BB0] text-sm mt-1">
                    {id === "analytics" && "Platform stats, engagement, and revenue"}
                    {id === "content" && "Community content moderation queue"}
                    {id === "users" && "View accounts, plans, and usage"}
                    {id === "settings" && "Platform configuration and toggles"}
                    {id === "modelOrders" && "Sandbox model payments, shipping addresses, and tracking"}
                    {id === "modelInquiries" && "School quotes and different-model requests"}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* ── Analytics ── */}
      {tab === "analytics" && (
        <AnalyticsTab
          refreshKey={refreshKey}
          onFetchSuccess={handleFetchSuccess}
          onFetchError={handleFetchError}
        />
      )}

      {/* ── Content Moderation ── */}
      {tab === "content" && (
        <div>
          <div className="flex items-center gap-2 mb-4">
            {(["pending", "all"] as const).map(f => (
              <button
                key={f}
                onClick={() => setContentFilter(f)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors capitalize ${
                  contentFilter === f
                    ? "bg-[#D1A84B] border-[#D1A84B] text-white"
                    : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white"
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
            <span className="text-[#8A9BB0] text-xs ml-2">{queueItems.length} items</span>
          </div>
          {contentError && (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm mb-4">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {contentError}
            </div>
          )}
          {contentLoading && !contentHasLoaded.current ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-5 h-5 text-[#D1A84B] animate-spin" />
            </div>
          ) : (
            <div className="space-y-3">
              {queueItems.length === 0 && (
                <div className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-8 text-center text-[#8A9BB0] text-sm">
                  <CheckCircle2 className="w-7 h-7 text-green-400 mx-auto mb-3" />
                  <p className="text-white font-medium text-sm">No pathways awaiting review</p>
                  <p className="text-[#8A9BB0] text-xs mt-1">New submissions from unverified accounts will appear here.</p>
                </div>
              )}
              {queueItems.map(item => (
                <div key={item.id} className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-4 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-white font-medium text-sm truncate">{item.title}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#8A9BB0]">
                      <span>by {item.ownerEmail ?? "Unknown account"}</span>
                      <span>{item.category ?? "Custom"} · {item.difficulty ?? "Unspecified"}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "Unknown date"}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <>
                        <button
                          onClick={() => handleContentReview(item.id, "approve")}
                          disabled={reviewingContentId === item.id}
                          className="flex items-center gap-1 text-green-400 hover:text-green-300 text-xs px-3 py-1.5 bg-green-500/10 hover:bg-green-500/15 rounded-full border border-green-500/20 transition-colors disabled:opacity-50"
                        >
                          {reviewingContentId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />} Approve
                        </button>
                        <button
                          onClick={() => handleContentReview(item.id, "reject")}
                          disabled={reviewingContentId === item.id}
                          className="flex items-center gap-1 text-red-400 hover:text-red-300 text-xs px-3 py-1.5 bg-red-500/10 hover:bg-red-500/15 rounded-full border border-red-500/20 transition-colors disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Remove
                        </button>
                    </>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Users ── */}
      {tab === "users" && (
        <div>
          {usersLoading && !usersHasLoaded.current && (
            <div className="flex items-center justify-center py-16 text-[#8A9BB0] gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Loading users…</span>
            </div>
          )}
          {usersError && !usersLoading && !usersHasLoaded.current && (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm mb-4">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {usersError}
            </div>
          )}
          {(!usersLoading || usersHasLoaded.current) && (!usersError || usersHasLoaded.current) && (
            <div className="overflow-hidden rounded-2xl border border-[#1B2331]">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#0D1422] border-b border-[#1B2331]">
                    <th className="text-left text-[#8A9BB0] font-medium px-5 py-3">Email</th>
                    <th className="text-left text-[#8A9BB0] font-medium px-4 py-3">Plan</th>
                    <th className="text-left text-[#8A9BB0] font-medium px-4 py-3 hidden sm:table-cell">Joined</th>
                    <th className="text-left text-[#8A9BB0] font-medium px-4 py-3 hidden md:table-cell">Subscription</th>
                    <th className="text-right text-[#8A9BB0] font-medium px-5 py-3">Trust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1B2331]">
                  {realUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-[#8A9BB0] text-sm">No users found</td>
                    </tr>
                  )}
                  {realUsers.map(u => (
                    <tr key={u.id} className="bg-[#0D1422] hover:bg-[#0D1422]/80">
                      <td className="px-5 py-3.5 text-white font-medium truncate max-w-[220px]">
                        <span className="inline-flex items-center gap-2">
                          {u.email ?? <span className="text-[#8A9BB0] italic">—</span>}
                          {u.verified && <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full text-green-300 bg-green-500/10 border border-green-500/20">Verified</span>}
                        </span>
                      </td>
                      <td className={`px-4 py-3.5 font-medium ${TIER_COLOR[u.plan] ?? "text-[#8A9BB0]"}`}>{u.plan}</td>
                      <td className="px-4 py-3.5 text-[#8A9BB0] hidden sm:table-cell">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-[#8A9BB0] font-mono text-xs hidden md:table-cell truncate max-w-[160px]">
                        {u.subscriptionId ?? <span className="not-italic text-[#8A9BB0]/50">none</span>}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => handleVerificationToggle(u)}
                          disabled={verifyingUserIds.has(u.id)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            u.verified
                              ? "border-[#8A9BB0]/40 text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]"
                              : "border-green-500/35 text-green-400 hover:text-green-300 hover:bg-green-500/10"
                          } disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                          {verifyingUserIds.has(u.id) ? "Updating…" : u.verified ? "Unverify" : "Verify"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="bg-[#0D1422] border-t border-[#1B2331] px-5 py-2.5 text-xs text-[#8A9BB0]">
                {realUsers.length.toLocaleString()} of {usersTotal.toLocaleString()} users shown
                {usersIsCapped && " · limited to 500"}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Pathways ── */}
      {tab === "pathways" && (
        <PathwaysTab
          refreshKey={refreshKey}
          onFetchSuccess={handleFetchSuccess}
          onFetchError={handleFetchError}
        />
      )}

      {/* ── Sandbox Model Orders ── */}
      {tab === "modelOrders" && <ModelOrdersTab />}
      {tab === "modelInquiries" && areModelInquiriesEnabled() && <ModelInquiriesTab />}

      {/* ── Affiliates ── */}
      {tab === "affiliates" && (
        <AffiliatesTab
          refreshKey={refreshKey}
          onFetchSuccess={handleFetchSuccess}
          onFetchError={handleFetchError}
        />
      )}

      {/* ── Settings ── */}
      {tab === "settings" && (
        <div className="space-y-4">
          <ClerkSyncFailuresCard
            refreshKey={refreshKey}
            onFetchSuccess={handleFetchSuccess}
            onFetchError={handleFetchError}
          />
          <ResyncPlanCard />
          <div className="flex items-center gap-2 mb-2">
            <p className="text-[#8A9BB0] text-xs">Platform toggles control new requests. The AI provider switch is stored in the database.</p>
            {settingsLoading && <Loader2 className="w-3.5 h-3.5 text-[#8A9BB0] animate-spin" />}
          </div>
          {settings.aiKillSwitchForcedOff && (
            <p className="text-amber-300 text-xs" role="status">
              AI provider calls are forced off by AI_KILL_SWITCH=true in the server environment.
            </p>
          )}
          {(
            [
              { key: "aiEnabled", label: "MAIA Chat Kill Switch (Stage 1)", description: "Blocks new authenticated and guest MAIA chat only; does not stop other AI provider calls or image generation." },
              { key: "maiaEnabled", label: "MAIA AI Chat", description: "Enable MAIA for all users (uses Replit-managed OpenAI)" },
              { key: "communityPosting", label: "Community Posting", description: "Allow users to create threads and replies" },
              { key: "contentDiscovery", label: "Content Discovery", description: "Show community content in Discovery Hub" },
              { key: "newRegistrations", label: "New Registrations", description: "Allow new accounts to be created" },
              { key: "maintenanceMode", label: "Maintenance Mode", description: "Show maintenance banner to non-admin users" },
            ] as const
          ).map(s => (
            <div key={s.key} className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-white font-medium text-sm">{s.label}</p>
                <p className="text-[#8A9BB0] text-xs mt-0.5">{s.description}</p>
              </div>
              <button
                onClick={() => toggleSetting(s.key)}
                disabled={savingKey === s.key || (s.key === "aiEnabled" && settings.aiKillSwitchForcedOff)}
                role="switch"
                aria-checked={settings[s.key]}
                className={`w-11 h-6 rounded-full border-2 relative transition-colors disabled:opacity-60 ${
                  settings[s.key] ? "bg-green-500 border-green-500" : "bg-[#1B2331] border-[#1B2331]"
                }`}
                aria-label={`Toggle ${s.label}`}
              >
                {savingKey === s.key
                  ? <Loader2 className="w-3 h-3 text-white absolute inset-0 m-auto animate-spin" />
                  : <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all ${
                      settings[s.key] ? "left-[calc(100%-1.25rem)]" : "left-0.5"
                    }`} />
                }
              </button>
            </div>
          ))}

          <section className="mt-8 bg-[#0D1422] border border-[#1B2331] rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-white font-semibold text-sm">AI provider usage</h3>
                <p className="text-[#8A9BB0] text-xs mt-1">
                  Prompt and response content are not stored. Internal accounts are excluded by default.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-[#AAB8C8] text-xs flex items-center gap-2">
                  Period
                  <select
                    value={aiUsageDays}
                    onChange={event => setAiUsageDays(Number(event.target.value) as 7 | 30 | 90)}
                    className="bg-[#111B2A] border border-[#293447] rounded-md px-2 py-1 text-white"
                  >
                    <option value={7}>7 days</option>
                    <option value={30}>30 days</option>
                    <option value={90}>90 days</option>
                  </select>
                </label>
                <label className="text-[#AAB8C8] text-xs flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeInternalAiUsage}
                    onChange={event => setIncludeInternalAiUsage(event.target.checked)}
                    className="accent-blue-500"
                  />
                  Include internal
                </label>
                {aiUsageLoading && <Loader2 className="w-3.5 h-3.5 text-[#8A9BB0] animate-spin" />}
              </div>
            </div>
            {aiUsageError ? (
              <p className="text-red-300 text-sm" role="alert">{aiUsageError}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead>
                    <tr className="text-[#8A9BB0] border-b border-[#1B2331]">
                      <th className="py-2 pr-3 font-medium">Credit action</th>
                      <th className="py-2 pr-3 font-medium">Model</th>
                      <th className="py-2 pr-3 font-medium text-right">Calls</th>
                      <th className="py-2 pr-3 font-medium text-right">Input tokens</th>
                      <th className="py-2 pr-3 font-medium text-right">Output tokens</th>
                      <th className="py-2 pr-3 font-medium text-right">Images</th>
                      <th className="py-2 pr-3 font-medium text-right">Avg latency</th>
                      <th className="py-2 font-medium text-right">Estimated cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aiUsageReport?.rows.length ? aiUsageReport.rows.map((row, index) => (
                      <tr key={`${row.creditAction}-${row.provider}-${row.model}-${index}`} className="border-b border-[#1B2331] last:border-0">
                        <td className="py-3 pr-3 text-white">
                          {row.creditAction}
                          {row.failedCalls > 0 && <span className="block text-amber-300 mt-1">{row.failedCalls} failed/interrupted</span>}
                        </td>
                        <td className="py-3 pr-3 text-[#C2CDDA]">{row.model}</td>
                        <td className="py-3 pr-3 text-right text-[#C2CDDA]">{row.calls.toLocaleString()}</td>
                        <td className="py-3 pr-3 text-right text-[#C2CDDA]">{row.inputTokens.toLocaleString()}</td>
                        <td className="py-3 pr-3 text-right text-[#C2CDDA]">{row.outputTokens.toLocaleString()}</td>
                        <td
                          className="py-3 pr-3 text-right text-[#C2CDDA]"
                          data-testid={`text-ai-usage-images-${index}`}
                        >
                          {row.imageCount.toLocaleString()}
                        </td>
                        <td
                          className="py-3 pr-3 text-right text-[#C2CDDA]"
                          data-testid={`text-ai-usage-latency-${index}`}
                        >
                          {row.averageLatencyMs === null ? "—" : `${row.averageLatencyMs.toLocaleString()} ms`}
                        </td>
                        <td className="py-3 text-right text-[#C2CDDA]">
                          {row.estimatedCostUsd === null
                            ? "Not configured"
                            : `$${Number(row.estimatedCostUsd).toFixed(6)}`}
                          {row.estimatedCalls < row.calls && (
                            <span className="block text-[#8A9BB0] mt-1">{row.estimatedCalls}/{row.calls} calls estimated</span>
                          )}
                        </td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-[#8A9BB0]">
                          {aiUsageLoading ? "Loading usage…" : "No AI provider calls in this period."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-[#718096] text-[11px] mt-3">
              Cost is recalculated using AI_TEXT_INPUT_USD_PER_MILLION_TOKENS, AI_TEXT_OUTPUT_USD_PER_MILLION_TOKENS, and AI_RECRAFT_USD_PER_IMAGE.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

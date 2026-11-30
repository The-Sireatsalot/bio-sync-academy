import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  Search, Loader2, AlertTriangle, ChevronDown, ChevronUp, Users,
  Route, Calculator, Zap, Upload, Sparkles, Coins, Activity,
} from "lucide-react";
import { api, type AdminUserActivity, type AdminActivityEvent, type AdminDirectorySync } from "../lib/api";

const EVENT_ICON: Record<AdminActivityEvent["type"], { Icon: typeof Route; color: string }> = {
  pathway_step:     { Icon: Route,      color: "text-[#D1A84B]" },
  med_math:         { Icon: Calculator, color: "text-green-400" },
  mini_quiz:        { Icon: Zap,        color: "text-yellow-400" },
  nclex_generation: { Icon: Sparkles,   color: "text-pink-400" },
  file_upload:      { Icon: Upload,     color: "text-orange-400" },
  credit_spend:     { Icon: Coins,      color: "text-red-400" },
};

function relativeTime(iso: string | null): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function Timeline({ userId, refreshKey }: { userId: string; refreshKey: number }) {
  const [events, setEvents] = useState<AdminActivityEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.admin.userActivityTimeline(userId)
      .then(d => { if (!cancelled) setEvents(d.events); })
      .catch((e: any) => { if (!cancelled) setError(e?.message ?? "Failed to load activity"); });
    return () => { cancelled = true; };
  }, [userId, refreshKey]);

  if (error) {
    return (
      <div className="flex items-center gap-2 px-5 py-4 text-red-400 text-xs">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {error}
      </div>
    );
  }
  if (events === null) {
    return (
      <div className="flex items-center gap-2 px-5 py-4 text-[#8A9BB0] text-xs">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading activity…
      </div>
    );
  }
  if (events.length === 0) {
    return (
      <div className="flex items-center gap-2 px-5 py-4 text-[#8A9BB0] text-xs">
        <Activity className="w-3.5 h-3.5 shrink-0" /> No recorded activity for this user yet.
      </div>
    );
  }
  return (
    <div className="max-h-80 overflow-y-auto px-5 py-3 space-y-2">
      {events.map((e, i) => {
        const { Icon, color } = EVENT_ICON[e.type] ?? { Icon: Activity, color: "text-[#8A9BB0]" };
        return (
          <div key={`${e.type}-${e.timestamp}-${i}`} className="flex items-start gap-3">
            <div className={`w-6 h-6 rounded-lg bg-[#1B2331] flex items-center justify-center shrink-0 mt-0.5 ${color}`}>
              <Icon className="w-3 h-3" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white text-xs">
                {e.label}
                {e.detail && <span className="text-[#8A9BB0]"> — {e.detail}</span>}
              </p>
            </div>
            <span className="text-[#8A9BB0] text-xs shrink-0" title={e.timestamp ?? undefined}>
              {relativeTime(e.timestamp)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function UserActivitySection({
  refreshKey,
  onFetchSuccess,
  onFetchError,
}: {
  refreshKey: number;
  onFetchSuccess?: () => void;
  onFetchError?: (error: unknown) => void;
}) {
  const [users, setUsers] = useState<AdminUserActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoaded = useRef(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [directoryMeta, setDirectoryMeta] = useState({ total: 0, isCapped: false, limit: 500 });
  const [directorySync, setDirectorySync] = useState<AdminDirectorySync | null>(null);

  useEffect(() => {
    setError(null);
    api.admin.userActivity()
      .then(d => {
        setUsers(d.users);
        setDirectoryMeta({ total: d.total, isCapped: d.isCapped, limit: d.limit });
        setDirectorySync(d.sync ?? null);
        setError(null);
        hasLoaded.current = true;
        onFetchSuccess?.();
      })
      .catch((e: any) => {
        setError(e?.message ?? "Failed to load user activity");
        onFetchError?.(e);
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(u => (u.email ?? "").toLowerCase().includes(q));
  }, [users, query]);

  return (
    <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#D1A84B]" />
          <p className="text-white font-medium text-sm">User Activity</p>
          {!loading && !error && (
            <span className="text-[#8A9BB0] text-xs">
              {filtered.length.toLocaleString()} shown
              {directoryMeta.isCapped && ` · ${directoryMeta.total.toLocaleString()} total (limited to ${directoryMeta.limit})`}
            </span>
          )}
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8A9BB0] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by email…"
            className="bg-[#070B14] border border-[#1B2331] rounded-xl pl-9 pr-4 py-2 text-white text-xs outline-none focus:border-[#D1A84B]/50 placeholder:text-[#8A9BB0]/50 w-56"
          />
        </div>
      </div>

      {directorySync && directorySync.status !== "ready" && (
        <div className="flex items-start gap-2 mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>{directorySync.message ?? "The account directory may be incomplete while synchronization is in progress."}</span>
        </div>
      )}

      {loading && !hasLoaded.current ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="w-5 h-5 text-[#D1A84B] animate-spin" />
        </div>
      ) : error && !hasLoaded.current ? (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-[#8A9BB0] text-sm py-6 text-center">
          {query ? "No users match that email." : "No users yet."}
        </p>
      ) : (
        <div className="max-h-[480px] overflow-y-auto border border-[#1B2331] rounded-xl">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-[#0D1422]">
              <tr className="text-[#8A9BB0] text-xs border-b border-[#1B2331]">
                <th className="px-4 py-2.5 font-medium">Email</th>
                <th className="px-3 py-2.5 font-medium">Plan</th>
                <th className="px-4 py-2.5 font-medium">Last Active</th>
                <th className="px-3 py-2.5 font-medium text-right">Pathway Steps</th>
                <th className="px-3 py-2.5 font-medium text-right">Med Math</th>
                <th className="px-3 py-2.5 font-medium text-right">Quiz Scores</th>
                <th className="px-3 py-2.5 font-medium text-right">Files</th>
                <th className="px-3 py-2.5 font-medium text-right">Credits Used</th>
                <th className="px-3 py-2.5 w-8" />
              </tr>
            </thead>
            <tbody>
              {filtered.map(u => (
                <Fragment key={u.id}>
                  <tr
                    onClick={() => setExpanded(expanded === u.id ? null : u.id)}
                    className="text-xs border-b border-[#1B2331]/60 hover:bg-[#1B2331]/30 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-2.5 text-white max-w-[220px] truncate">
                      {u.email ?? <span className="text-[#8A9BB0] italic">no email</span>}
                    </td>
                    <td className="px-3 py-2.5 text-[#D1A84B] font-medium">{u.plan}</td>
                    <td className="px-4 py-2.5 text-[#8A9BB0]" title={u.lastActive ?? undefined}>
                      {relativeTime(u.lastActive)}
                    </td>
                    <td className="px-3 py-2.5 text-white text-right">{u.pathwaySteps}</td>
                    <td className="px-3 py-2.5 text-white text-right">{u.medMathAttempts}</td>
                    <td className="px-3 py-2.5 text-white text-right">{u.quizScores}</td>
                    <td className="px-3 py-2.5 text-white text-right">{u.filesUploaded}</td>
                    <td className="px-3 py-2.5 text-white text-right">{u.creditsUsed}</td>
                    <td className="px-3 py-2.5 text-[#8A9BB0]">
                      {expanded === u.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </td>
                  </tr>
                  {expanded === u.id && (
                    <tr className="border-b border-[#1B2331]/60">
                      <td colSpan={9} className="bg-[#070B14]">
                        <Timeline userId={u.id} refreshKey={refreshKey} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

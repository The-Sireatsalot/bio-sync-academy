import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { api, type AdminModelInquiry, type ModelInquiryStatus } from "../lib/api";

const STATUSES: ModelInquiryStatus[] = ["new", "replied", "closed"];
const TYPE_LABEL: Record<AdminModelInquiry["type"], string> = {
  school_quote: "School quote",
  different_model: "Different model",
};
const NOTIFY_CLS: Record<AdminModelInquiry["notificationStatus"], string> = {
  pending: "text-amber-300", sent: "text-green-400", failed: "text-red-400", skipped: "text-[#8A9BB0]",
};

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  try { return JSON.stringify(value); } catch { return "-"; }
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-US");
}

function InquiryCard({ inquiry, onUpdated }: { inquiry: AdminModelInquiry; onUpdated: () => void }) {
  const [status, setStatus] = useState<ModelInquiryStatus>(inquiry.status);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<"ok" | "err" | null>(null);
  const [errMsg, setErrMsg] = useState("");

  useEffect(() => { setStatus(inquiry.status); }, [inquiry.status]);

  async function save() {
    if (saving) return;
    setSaving(true);
    setResult(null);
    try {
      await api.admin.updateModelInquiry(inquiry.id, status);
      setResult("ok");
      onUpdated();
    } catch (e) {
      setErrMsg(e instanceof Error && e.message ? e.message : "Status update failed.");
      setResult("err");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article data-testid={`inquiry-${inquiry.id}`} className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="px-2 py-0.5 rounded bg-[#1B2331] text-white font-medium">{TYPE_LABEL[inquiry.type] ?? inquiry.type}</span>
        <span data-testid={`inquiry-status-${inquiry.id}`} className="px-2 py-0.5 rounded bg-[#1B2331] text-[#D1A84B] capitalize">{inquiry.status}</span>
        <span className={NOTIFY_CLS[inquiry.notificationStatus]}>Notification: {inquiry.notificationStatus}</span>
        <span className="text-[#8A9BB0] ml-auto">Received {formatTime(inquiry.createdAt)} · Updated {formatTime(inquiry.updatedAt)}</span>
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-[180px_1fr] text-sm">
        {Object.entries(inquiry.fields).map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="text-[#8A9BB0] text-xs pt-0.5">{key}</dt>
            <dd className="text-white whitespace-pre-wrap break-words">{formatValue(value)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label htmlFor={`status-${inquiry.id}`} className="text-xs text-[#8A9BB0]">Status</label>
        <select
          id={`status-${inquiry.id}`}
          data-testid={`select-inquiry-status-${inquiry.id}`}
          value={status}
          onChange={(e) => { setStatus(e.target.value as ModelInquiryStatus); setResult(null); }}
          className="bg-[#070B14] border border-[#1B2331] rounded-lg px-3 py-1.5 text-white text-sm"
        >
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button
          type="button"
          onClick={save}
          disabled={saving || status === inquiry.status}
          data-testid={`button-save-inquiry-${inquiry.id}`}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 text-white text-xs font-medium"
        >
          {saving && <Loader2 className="w-3 h-3 animate-spin" />} {saving ? "Saving" : "Save status"}
        </button>
        {result === "ok" && <span role="status" className="flex items-center gap-1 text-green-400 text-xs"><CheckCircle2 className="w-3.5 h-3.5" /> Saved</span>}
        {result === "err" && <span role="alert" className="flex items-center gap-1 text-red-400 text-xs"><AlertTriangle className="w-3.5 h-3.5" /> {errMsg}</span>}
      </div>
    </article>
  );
}

export default function ModelInquiriesTab() {
  const [inquiries, setInquiries] = useState<AdminModelInquiry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api.admin.modelInquiries()
      .then((d) => setInquiries(d.inquiries))
      .catch((e) => setError(e instanceof Error && e.message ? e.message : "Failed to load inquiries."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[#8A9BB0] text-sm">{inquiries ? `${inquiries.length} inquir${inquiries.length === 1 ? "y" : "ies"}` : "Model inquiries"}</p>
        <button onClick={load} disabled={loading} className="flex items-center gap-1 text-xs text-[#8A9BB0] hover:text-white disabled:opacity-40">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>
      {error && (
        <div role="alert" className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      {loading && !inquiries && (
        <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-32 rounded-xl bg-[#0D1422] border border-[#1B2331] animate-pulse" />)}</div>
      )}
      {inquiries && inquiries.length === 0 && (
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-8 text-center text-sm text-[#8A9BB0]">No model inquiries yet.</div>
      )}
      {inquiries?.map((inq) => <InquiryCard key={inq.id} inquiry={inq} onUpdated={load} />)}
    </div>
  );
}

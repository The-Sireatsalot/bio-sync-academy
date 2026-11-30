import PageMeta from "../components/PageMeta";
import { useState, useEffect, useRef } from "react";
import { Search, Pill, ShieldAlert, AlertTriangle, X, ExternalLink, Loader2, FlaskConical } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useMaiaPageContext } from "../contexts/MaiaContext";

interface FdaDrug {
  id: string;
  genericName: string;
  brandNames: string[];
  drugClass: string;
  route: string;
  manufacturer: string;
  hasBoxedWarning: boolean;
  indicationsAndUsage: string;
  warnings: string;
  drugInteractions: string;
  dosageAndAdministration: string;
  contraindications: string;
  adverseReactions: string;
  boxedWarning: string;
  mechanismOfAction: string;
  description: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function truncate(text: string, max = 600): string {
  if (!text) return "";
  const clean = text.replace(/^\d+\s+/gm, "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max).replace(/\s+\S*$/, "") + " …";
}

function useDebounce(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

// ─── Detail Modal ─────────────────────────────────────────────────────────────

function Section({ title, content, colorCls }: { title: string; content: string; colorCls?: string }) {
  if (!content) return null;
  return (
    <div className={`rounded-xl p-5 border ${colorCls || "bg-[#1B2331]/30 border-[#1B2331]"}`}>
      <h4 className="text-white font-bold mb-2 text-sm">{title}</h4>
      <p className="text-[#8A9BB0] text-sm leading-relaxed whitespace-pre-line">{truncate(content, 800)}</p>
    </div>
  );
}

function DetailModal({ drug, onClose }: { drug: FdaDrug; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={ref}
        className="bg-[#0D1422] border border-[#1B2331] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto relative"
      >
        {/* Header */}
        <div className="sticky top-0 bg-[#0D1422] border-b border-[#1B2331] px-6 py-5 flex items-start justify-between gap-4 z-10">
          <div className="flex-1 min-w-0">
            {drug.hasBoxedWarning && (
              <div className="flex items-center gap-1.5 mb-2 text-red-400 text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" /> BOXED WARNING
              </div>
            )}
            <h2 className="text-2xl font-bold text-white capitalize truncate">{drug.genericName}</h2>
            {drug.brandNames.length > 0 && (
              <p className="text-[#8A9BB0] text-sm mt-0.5 truncate">
                {drug.brandNames.join(" · ")}
              </p>
            )}
            <div className="flex flex-wrap gap-2 mt-3">
              {drug.drugClass && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#D1A84B]/10 border border-[#D1A84B]/25 text-[#D1A84B] text-xs font-medium">
                  {drug.drugClass}
                </span>
              )}
              {drug.route && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#1B2331] text-[#8A9BB0] text-xs">
                  {drug.route}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[#8A9BB0] hover:text-white transition-colors shrink-0 p-1 rounded-lg hover:bg-[#1B2331]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          {drug.boxedWarning && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-5">
              <h4 className="text-red-400 font-bold flex items-center gap-2 mb-2 text-sm">
                <AlertTriangle className="w-4 h-4" /> Boxed Warning (Black Box)
              </h4>
              <p className="text-red-200/80 text-sm leading-relaxed">{truncate(drug.boxedWarning, 600)}</p>
            </div>
          )}

          <Section
            title="Description"
            content={drug.description}
            colorCls="bg-[#1B2331]/30 border-[#1B2331]"
          />

          <Section
            title="Mechanism of Action"
            content={drug.mechanismOfAction}
            colorCls="bg-purple-500/8 border-purple-500/20"
          />

          <Section
            title="Indications & Usage"
            content={drug.indicationsAndUsage}
            colorCls="bg-green-500/8 border-green-500/20"
          />

          <Section
            title="Dosage & Administration"
            content={drug.dosageAndAdministration}
            colorCls="bg-blue-500/8 border-blue-500/20"
          />

          <Section
            title="Warnings & Precautions"
            content={drug.warnings}
            colorCls="bg-yellow-500/8 border-yellow-500/20"
          />

          <Section
            title="Contraindications"
            content={drug.contraindications}
            colorCls="bg-red-500/8 border-red-500/20"
          />

          <Section
            title="Drug Interactions"
            content={drug.drugInteractions}
            colorCls="bg-orange-500/8 border-orange-500/20"
          />

          <Section
            title="Adverse Reactions"
            content={drug.adverseReactions}
            colorCls="bg-[#1B2331]/30 border-[#1B2331]"
          />
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#1B2331] flex items-center justify-between">
          <a
            href={`https://www.accessdata.fda.gov/scripts/cder/daf/index.cfm?event=overview.process&ApplNo=${drug.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-[#8A9BB0] hover:text-[#D1A84B] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" /> View on FDA.gov
          </a>
          <span className="text-xs text-[#4A5568]">Source: FDA OpenFDA · {new Date().getFullYear()}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Drug Card ────────────────────────────────────────────────────────────────

function DrugCard({ drug, onClick }: { drug: FdaDrug; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 hover:border-[#D1A84B]/40 hover:-translate-y-0.5 transition-all cursor-pointer group text-left w-full"
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl bg-[#D1A84B]/10 flex items-center justify-center shrink-0">
          <Pill className="w-4.5 h-4.5 text-[#D1A84B]" />
        </div>
        {drug.hasBoxedWarning && (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-[10px] font-semibold uppercase tracking-wide shrink-0">
            <AlertTriangle className="w-3 h-3" /> BBW
          </span>
        )}
      </div>

      <h3 className="text-white font-bold capitalize group-hover:text-[#D1A84B] transition-colors text-sm leading-snug mb-1">
        {drug.genericName || "—"}
      </h3>
      {drug.brandNames.length > 0 && (
        <p className="text-[#8A9BB0] text-xs mb-2 truncate">
          {drug.brandNames.slice(0, 2).join(" · ")}
        </p>
      )}

      {drug.drugClass && (
        <span className="inline-block px-2 py-0.5 rounded-full bg-[#1B2331] text-[#8A9BB0] text-[10px] font-medium mt-1">
          {drug.drugClass.length > 40 ? drug.drugClass.slice(0, 40) + "…" : drug.drugClass}
        </span>
      )}

      {drug.route && (
        <p className="text-[#4A5568] text-[10px] mt-2 uppercase tracking-wider">{drug.route}</p>
      )}
    </button>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function Skeleton() {
  return (
    <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 h-36 animate-pulse" />
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DrugCardsPage() {
  const [search, setSearch] = useState("");
  const [selectedDrug, setSelectedDrug] = useState<FdaDrug | null>(null);
  const debouncedSearch = useDebounce(search, 500);

  const { data, isLoading, isError, error } = useQuery<FdaDrug[]>({
    queryKey: ["drugs", debouncedSearch],
    queryFn: () => api.drugs.list(debouncedSearch || undefined),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const drugs = data ?? [];

  // Expose the current drug view to MAIA for "Use what I'm looking at".
  useMaiaPageContext(
    selectedDrug
      ? `I'm looking at the FDA drug label for ${selectedDrug.genericName}${
          selectedDrug.brandNames.length > 0 ? ` (${selectedDrug.brandNames.slice(0, 3).join(", ")})` : ""
        }. Can you explain its key nursing considerations, indications, and safety warnings?`
      : debouncedSearch
      ? `I'm searching the FDA Drug Index for "${debouncedSearch}". Can you tell me what I should know about this medication as a nursing student?`
      : "I'm browsing the FDA Drug Index of common NCLEX-relevant drugs. Can you help me study medications and their nursing implications?"
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Drug Cards — Bio-Sync Academy"
        description="Browse nursing drug cards with mechanism of action, dosing, contraindications, and nursing implications — organized for NCLEX and clinical practice."
        path="/drugs"
      />
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <FlaskConical className="w-8 h-8 text-[#D1A84B]" />
          <h1 className="text-3xl font-bold text-white">FDA Drug Index</h1>
        </div>
        <p className="text-[#8A9BB0] text-sm mb-4">
          Real-time drug label data from the FDA OpenFDA database — indications, warnings, interactions, dosing, and more.
        </p>

        {/* Search */}
        <div className="relative max-w-xl">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#8A9BB0]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by generic or brand name (e.g. metformin, aspirin)…"
            className="w-full bg-[#0D1422] border border-[#1B2331] rounded-full py-3 pl-12 pr-12 text-white placeholder:text-[#8A9BB0] focus:outline-none focus:border-[#D1A84B] focus:ring-1 focus:ring-[#D1A84B]/30 transition-colors"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-[#8A9BB0] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Status row */}
        <div className="flex items-center gap-3 mt-3">
          {isLoading ? (
            <div className="flex items-center gap-2 text-[#8A9BB0] text-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {debouncedSearch ? `Searching FDA for "${debouncedSearch}"…` : "Loading common nursing drugs…"}
            </div>
          ) : (
            <p className="text-[#8A9BB0] text-xs">
              {!debouncedSearch
                ? `Showing ${drugs.length} common NCLEX-relevant drugs`
                : drugs.length > 0
                ? `${drugs.length} result${drugs.length !== 1 ? "s" : ""} for "${debouncedSearch}"`
                : `No results for "${debouncedSearch}"`}
              {!isLoading && (
                <span className="ml-2 text-[#4A5568]">· Source: FDA OpenFDA</span>
              )}
            </p>
          )}
          {isLoading && <ShieldAlert className="w-4 h-4 text-[#D1A84B] opacity-0" />}
        </div>
      </div>

      {/* Error */}
      {isError && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 text-center mb-6">
          <AlertTriangle className="w-8 h-8 text-red-400 mx-auto mb-3" />
          <p className="text-red-300 font-semibold mb-1">Could not reach FDA API</p>
          <p className="text-[#8A9BB0] text-sm">{(error as Error)?.message || "Network error. Check your connection and try again."}</p>
        </div>
      )}

      {/* Skeleton grid */}
      {isLoading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {Array.from({ length: 20 }).map((_, i) => <Skeleton key={i} />)}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !isError && drugs.length === 0 && debouncedSearch && (
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-12 text-center max-w-md mx-auto">
          <Pill className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-40" />
          <p className="text-white font-semibold mb-2">No drugs found for "{debouncedSearch}"</p>
          <p className="text-[#8A9BB0] text-sm mb-4">
            Try the generic name (e.g. "metoprolol" instead of "Lopressor") or a shorter term.
          </p>
          <button
            onClick={() => setSearch("")}
            className="text-[#D1A84B] hover:underline text-sm"
          >
            Browse common drugs
          </button>
        </div>
      )}

      {/* Drug grid */}
      {!isLoading && drugs.length > 0 && (
        <>
          {!debouncedSearch && (
            <h2 className="text-white font-semibold mb-4 text-sm uppercase tracking-wider text-[#8A9BB0]">
              Common NCLEX-Relevant Drugs
            </h2>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {drugs.map((drug) => (
              <DrugCard
                key={drug.id || drug.genericName}
                drug={drug}
                onClick={() => setSelectedDrug(drug)}
              />
            ))}
          </div>
        </>
      )}

      {/* BBW legend */}
      <div className="mt-8 flex items-center gap-2 text-xs text-[#4A5568]">
        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 font-semibold text-[10px]">
          <AlertTriangle className="w-3 h-3" /> BBW
        </span>
        = Black Box Warning (FDA boxed warning)
      </div>

      {/* Detail modal */}
      {selectedDrug && (
        <DetailModal drug={selectedDrug} onClose={() => setSelectedDrug(null)} />
      )}
    </div>
  );
}

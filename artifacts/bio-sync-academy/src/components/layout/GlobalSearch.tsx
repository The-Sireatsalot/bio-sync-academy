import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search, X, GraduationCap, Brain, Library, Pill, Users, BookOpen,
  FileText, ShoppingBag, Route, Zap, ArrowRight, Loader2,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api, type PathwayListResponse } from "../../lib/api";
import { useAuth } from "../../contexts/AuthContext";
import { PATHWAYS_RELATED_ROUTES, usePathwaysAvailability } from "../../lib/pathwayVisibility";

// ─── Static page index ──────────────────────────────────────────────────────

interface StaticPage {
  label: string;
  description: string;
  to: string;
  icon: typeof GraduationCap;
  category: string;
}

const STATIC_PAGES: StaticPage[] = [
  // Teach Me
  { label: "Study Pathways", description: "Duolingo-style mastery courses", to: "/pathways", icon: Route, category: "Teach Me" },
  { label: "Clinical Tools", description: "Calculators & interaction checker", to: "/clinical", icon: GraduationCap, category: "Teach Me" },
  { label: "FDA Drug Index", description: "134K+ drug entries", to: "/drugs", icon: Pill, category: "Teach Me" },
  { label: "Knowledge Web", description: "Interactive concept map", to: "/knowledge-web", icon: Brain, category: "Teach Me" },
  // Test Me
  { label: "NCLEX Practice", description: "Adaptive question bank", to: "/nclex", icon: Brain, category: "Test Me" },
  { label: "Review Queue", description: "Due flashcards & missed questions", to: "/review", icon: BookOpen, category: "Test Me" },
  // Library
  { label: "Document Library", description: "Upload & generate from your materials", to: "/files", icon: FileText, category: "Library" },
  { label: "Discovery Hub", description: "Explore community pathways", to: "/discovery", icon: Library, category: "Community" },
  { label: "Community", description: "Forums & peer support", to: "/community", icon: Users, category: "Community" },
  { label: "Teams", description: "Study groups & cohorts", to: "/teams", icon: Users, category: "Community" },
  { label: "Blog", description: "Tips, guides & updates", to: "/blog", icon: BookOpen, category: "Community" },
  { label: "Learn", description: "Bio-Sync lessons & video content", to: "/learn", icon: GraduationCap, category: "Official" },
  { label: "Marketplace", description: "Official tools & study resources", to: "/marketplace", icon: ShoppingBag, category: "Official" },
  // Account
  { label: "My Account", description: "Profile & settings", to: "/account", icon: GraduationCap, category: "Account" },
  { label: "Pricing & Plans", description: "Upgrade your plan", to: "/pricing", icon: Zap, category: "Account" },
  { label: "Credits", description: "View & top up your credits", to: "/credits", icon: Zap, category: "Account" },
  { label: "Notifications", description: "Your alerts & updates", to: "/notifications", icon: Library, category: "Account" },
  { label: "Affiliate Program", description: "Earn by referring students", to: "/affiliate", icon: Users, category: "Account" },
  { label: "MAIA AI Tutor", description: "Chat with your AI nursing tutor", to: "/maia", icon: Brain, category: "AI" },
];

// ─── Types ──────────────────────────────────────────────────────────────────

interface SearchResult {
  id: string;
  label: string;
  description?: string;
  to: string;
  icon: typeof Search;
  category: string;
  badge?: string;
}

interface SearchRecord {
  [key: string]: unknown;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fuzzy(text: string, query: string): boolean {
  const t = text.toLowerCase();
  const q = query.toLowerCase().trim();
  if (!q) return true;
  // direct substring match first
  if (t.includes(q)) return true;
  // word prefix match
  const words = q.split(/\s+/);
  return words.every(w => t.includes(w));
}

function asRecords(value: unknown): SearchRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is SearchRecord =>
    item !== null && typeof item === "object" && !Array.isArray(item)
  );
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function firstString(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value.find((item): item is string => typeof item === "string") ?? "";
}

// ─── Main component ───────────────────────────────────────────────────────────

interface GlobalSearchProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearch({ open, onClose }: GlobalSearchProps) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { canAccessPathways } = usePathwaysAvailability();
  const [query, setQuery] = useState("");
  const [debouncedDrug, setDebouncedDrug] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Debounce drug query (heavier API call)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedDrug(query), 350);
    return () => clearTimeout(t);
  }, [query]);

  // Reset on open
  useEffect(() => {
    if (open) {
      setQuery("");
      setDebouncedDrug("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // Pathways
  const { data: pathwayResponse } = useQuery<PathwayListResponse>({
    queryKey: ["pathways"],
    queryFn: () => api.pathways.list(),
    enabled: isAuthenticated && canAccessPathways,
    staleTime: 60_000,
    retry: false,
  });
  const pathways = asRecords(pathwayResponse?.pathways);

  // Community threads
  const { data: threadResponse } = useQuery<unknown>({
    queryKey: ["community-threads"],
    queryFn: () => api.community.threads(),
    enabled: canAccessPathways,
    staleTime: 60_000,
    retry: false,
  });
  const threads = asRecords(threadResponse);

  // Drugs (only when query is long enough)
  const { data: drugResponse, isFetching: drugsLoading } = useQuery<unknown>({
    queryKey: ["drug-search", debouncedDrug],
    queryFn: () => api.drugs.list(debouncedDrug),
    enabled: debouncedDrug.length >= 2,
    staleTime: 30_000,
    retry: false,
  });
  const drugs = asRecords(drugResponse);

  // Build results
  const results: SearchResult[] = [];
  const visibleStaticPages = STATIC_PAGES.filter(page =>
    canAccessPathways ||
    !PATHWAYS_RELATED_ROUTES.some(route =>
      page.to === route || page.to.startsWith(`${route}/`),
    ),
  );

  const q = query.trim();

  if (!q) {
    // Default: show top pages
    visibleStaticPages.slice(0, 8).forEach(p => {
      results.push({ id: p.to, label: p.label, description: p.description, to: p.to, icon: p.icon, category: p.category });
    });
  } else {
    // Static pages
    visibleStaticPages.filter(p => fuzzy(p.label + " " + (p.description ?? ""), q)).forEach(p => {
      results.push({ id: p.to, label: p.label, description: p.description, to: p.to, icon: p.icon, category: "Pages" });
    });

    // Pathways
    if (canAccessPathways && pathways) {
      pathways
        .filter(pw => fuzzy(
          `${asString(pw.title)} ${asString(pw.description)} ${asString(pw.subject)}`,
          q,
        ))
        .slice(0, 4)
        .forEach(pw => {
          const id = asString(pw.id);
          const title = asString(pw.title) || "Pathway";
          const description = asString(pw.subject) || asString(pw.description) || "Study pathway";
          results.push({
            id: `pathway-${id}`,
            label: title,
            description,
            to: `/pathways/${id}`,
            icon: Route,
            category: "Your Pathways",
          });
        });
    }

    // Community threads
    if (canAccessPathways && threads) {
      threads
        .filter(t => fuzzy(
          `${asString(t.title)} ${asString(t.body) || asString(t.content)}`,
          q,
        ))
        .slice(0, 3)
        .forEach(t => {
          const id = asString(t.id);
          const slug = asString(t.slug);
          results.push({
            id: `thread-${id}`,
            label: asString(t.title) || "Thread",
            description: "Community discussion",
            to: `/community/thread/${slug || id}`,
            icon: Users,
            category: "Community",
          });
        });
    }

    // Drugs
    if (drugs && q.length >= 2) {
      drugs.slice(0, 4).forEach(d => {
        const id = asString(d.id);
        const genericName = asString(d.genericName);
        const brandName = asString(d.brandName) || firstString(d.brandNames);
        results.push({
          id: `drug-${id || genericName}`,
          label: genericName || brandName || "Drug",
          description: brandName ? `Brand: ${brandName}` : "FDA Drug Entry",
          to: `/drugs`,
          icon: Pill,
          category: "FDA Drug Index",
          badge: "Drug",
        });
      });
    }
  }

  // Clamp active index
  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    setActiveIndex(index => Math.max(0, Math.min(index, Math.max(results.length - 1, 0))));
  }, [results.length]);

  const handleSelect = useCallback((result: SearchResult) => {
    navigate(result.to);
    onClose();
  }, [navigate, onClose]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex(i => results.length > 0 ? Math.min(i + 1, results.length - 1) : 0);
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex(i => Math.max(i - 1, 0));
      }
      if (e.key === "Enter" && results[activeIndex]) {
        handleSelect(results[activeIndex]);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, results, activeIndex, handleSelect, onClose]);

  // Scroll active into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${activeIndex}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!open) return null;

  // Group results
  const groups: Record<string, SearchResult[]> = {};
  for (const r of results) {
    if (!groups[r.category]) groups[r.category] = [];
    groups[r.category].push(r);
  }

  let flatIndex = 0;
  const groupEntries = Object.entries(groups);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[10vh] px-4"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative w-full max-w-xl bg-[#0D1422] border border-[#1B2331] rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={e => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#1B2331]">
          <Search className="w-5 h-5 text-[#8A9BB0] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search pages, pathways, drugs, community…"
            className="flex-1 bg-transparent text-white placeholder:text-[#4A5568] text-sm outline-none"
          />
          {drugsLoading && <Loader2 className="w-4 h-4 text-[#8A9BB0] animate-spin shrink-0" />}
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="text-[#8A9BB0] hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-[#4A5568] border border-[#1B2331] rounded">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[60vh] overflow-y-auto py-2">
          {results.length === 0 && q ? (
            <div className="px-4 py-8 text-center text-[#8A9BB0] text-sm">
              No results for "<span className="text-white">{q}</span>"
            </div>
          ) : (
            groupEntries.map(([category, items]) => (
              <div key={category} className="mb-1">
                <div className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8A9BB0]/60">
                  {category}
                </div>
                {items.map(result => {
                  const idx = flatIndex++;
                  const Icon = result.icon;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={result.id}
                      data-index={idx}
                      onClick={() => handleSelect(result)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors group ${
                        isActive ? "bg-[#1B2331]" : "hover:bg-[#1B2331]/60"
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isActive ? "bg-[#D1A84B]/20" : "bg-[#1B2331]"
                      }`}>
                        <Icon className={`w-4 h-4 ${isActive ? "text-[#D1A84B]" : "text-[#8A9BB0]"}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-medium truncate ${isActive ? "text-white" : "text-[#C8D6E8]"}`}>
                            {result.label}
                          </span>
                          {result.badge && (
                            <span className="px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider rounded-full bg-[#D1A84B]/10 text-[#D1A84B] border border-[#D1A84B]/20">
                              {result.badge}
                            </span>
                          )}
                        </div>
                        {result.description && (
                          <div className="text-xs text-[#8A9BB0] truncate mt-0.5">{result.description}</div>
                        )}
                      </div>
                      <ArrowRight className={`w-3.5 h-3.5 shrink-0 transition-opacity ${isActive ? "text-[#8A9BB0] opacity-100" : "opacity-0"}`} />
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer hint */}
        <div className="px-4 py-2 border-t border-[#1B2331] flex items-center gap-4 text-[10px] text-[#4A5568]">
          <span className="flex items-center gap-1"><kbd className="font-mono">↑↓</kbd> navigate</span>
          <span className="flex items-center gap-1"><kbd className="font-mono">↵</kbd> open</span>
          <span className="flex items-center gap-1"><kbd className="font-mono">esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}

// ─── Search trigger button ────────────────────────────────────────────────────

interface SearchButtonProps {
  onClick: () => void;
}

export function SearchButton({ onClick }: SearchButtonProps) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1B2331]/60 border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#2A3444] transition-all text-sm group"
      aria-label="Search"
    >
      <Search className="w-4 h-4" />
      <span className="hidden lg:block text-xs">Search</span>
      <kbd className="hidden lg:flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-mono bg-[#0D1422] border border-[#2A3444] rounded text-[#4A5568] group-hover:text-[#8A9BB0] transition-colors">
        ⌘K
      </kbd>
    </button>
  );
}

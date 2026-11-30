import PageMeta from "../components/PageMeta";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Map, Play, Star, BookOpen, ChevronRight,
  Sparkles, Trophy, Users, Loader2, AlertCircle, Upload, Brain,
  X, FileText, Wand2, Layers, Stethoscope, Trash2, Link2, GraduationCap, Zap, Pill,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../lib/api";
import FlashcardsPanel from "../components/study/FlashcardsPanel";
import ProceduresPanel from "../components/study/ProceduresPanel";
import DrugStudyTab from "../components/study/DrugStudyTab";
import ExtraPracticeDrill from "../components/study/ExtraPracticeDrill";
import { useExtraPractice } from "../hooks/useExtraPractice";

type TeachTab = "pathways" | "flashcards" | "procedures" | "drugs";

interface PathwaySummary {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  status: "official" | "ai-generated" | "pending" | "community";
  moduleCount: number;
  lessonCount: number;
  createdAt?: string;
  sourceFiles?: string[];
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  official: { label: "Official", cls: "bg-[#D1A84B]/10 text-[#D1A84B] border-[#D1A84B]/20" },
  community: { label: "Community", cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  "ai-generated": { label: "AI-Generated", cls: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
  pending: { label: "Awaiting review", cls: "bg-amber-500/10 text-amber-300 border-amber-500/20" },
};

const DIFFICULTY_COLOR: Record<string, string> = {
  Beginner: "text-green-400",
  Intermediate: "text-yellow-400",
  Advanced: "text-red-400",
};

// Category → accent color + emoji icon
interface CategoryTheme {
  headerBg: string;      // Tailwind bg class for the header band
  headerBorder: string;  // Tailwind border color for the header band
  iconBg: string;        // Background for the icon circle
  textColor: string;     // Text / icon color
  emoji: string;         // Emoji representing the category
}

const CATEGORY_THEME: Record<string, CategoryTheme> = {
  Pharmacology: {
    headerBg: "bg-purple-900/40",
    headerBorder: "border-purple-500/30",
    iconBg: "bg-purple-600/25",
    textColor: "text-purple-300",
    emoji: "💊",
  },
  Cardiovascular: {
    headerBg: "bg-red-900/30",
    headerBorder: "border-red-500/30",
    iconBg: "bg-red-500/20",
    textColor: "text-red-300",
    emoji: "❤️",
  },
  Fundamentals: {
    headerBg: "bg-blue-900/30",
    headerBorder: "border-blue-500/30",
    iconBg: "bg-blue-500/20",
    textColor: "text-blue-300",
    emoji: "📋",
  },
  Respiratory: {
    headerBg: "bg-cyan-900/30",
    headerBorder: "border-cyan-500/30",
    iconBg: "bg-cyan-500/20",
    textColor: "text-cyan-300",
    emoji: "🫁",
  },
  Neurology: {
    headerBg: "bg-indigo-900/30",
    headerBorder: "border-indigo-500/30",
    iconBg: "bg-indigo-500/20",
    textColor: "text-indigo-300",
    emoji: "🧠",
  },
  "Mental Health": {
    headerBg: "bg-teal-900/30",
    headerBorder: "border-teal-500/30",
    iconBg: "bg-teal-500/20",
    textColor: "text-teal-300",
    emoji: "🧘",
  },
  Pediatrics: {
    headerBg: "bg-pink-900/30",
    headerBorder: "border-pink-500/30",
    iconBg: "bg-pink-500/20",
    textColor: "text-pink-300",
    emoji: "🧒",
  },
  "Maternal-Newborn": {
    headerBg: "bg-rose-900/30",
    headerBorder: "border-rose-500/30",
    iconBg: "bg-rose-500/20",
    textColor: "text-rose-300",
    emoji: "👶",
  },
  Gastrointestinal: {
    headerBg: "bg-amber-900/30",
    headerBorder: "border-amber-500/30",
    iconBg: "bg-amber-500/20",
    textColor: "text-amber-300",
    emoji: "🔬",
  },
  Renal: {
    headerBg: "bg-orange-900/30",
    headerBorder: "border-orange-500/30",
    iconBg: "bg-orange-500/20",
    textColor: "text-orange-300",
    emoji: "🫘",
  },
  Endocrine: {
    headerBg: "bg-lime-900/30",
    headerBorder: "border-lime-500/30",
    iconBg: "bg-lime-500/20",
    textColor: "text-lime-300",
    emoji: "🧬",
  },
  Musculoskeletal: {
    headerBg: "bg-stone-800/60",
    headerBorder: "border-stone-500/30",
    iconBg: "bg-stone-500/20",
    textColor: "text-stone-300",
    emoji: "🦴",
  },
  Immunology: {
    headerBg: "bg-green-900/30",
    headerBorder: "border-green-500/30",
    iconBg: "bg-green-500/20",
    textColor: "text-green-300",
    emoji: "🛡️",
  },
  Oncology: {
    headerBg: "bg-violet-900/30",
    headerBorder: "border-violet-500/30",
    iconBg: "bg-violet-500/20",
    textColor: "text-violet-300",
    emoji: "🎗️",
  },
  "Critical Care": {
    headerBg: "bg-red-950/60",
    headerBorder: "border-red-600/30",
    iconBg: "bg-red-700/20",
    textColor: "text-red-200",
    emoji: "⚡",
  },
};

const DEFAULT_THEME: CategoryTheme = {
  headerBg: "bg-[#D1A84B]/10",
  headerBorder: "border-[#D1A84B]/25",
  iconBg: "bg-[#D1A84B]/15",
  textColor: "text-[#D1A84B]",
  emoji: "📚",
};

const AI_THEME: CategoryTheme = {
  headerBg: "bg-purple-900/40",
  headerBorder: "border-purple-500/30",
  iconBg: "bg-purple-600/25",
  textColor: "text-purple-300",
  emoji: "✨",
};

function getCategoryTheme(pathway: PathwaySummary): CategoryTheme {
  if (pathway.status === "ai-generated" || pathway.status === "pending") return AI_THEME;
  return CATEGORY_THEME[pathway.category] ?? DEFAULT_THEME;
}

function PathwayCard({
  pathway,
  featured,
  onDelete,
}: {
  pathway: PathwaySummary;
  featured?: boolean;
  onDelete?: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const badge = STATUS_BADGE[pathway.status] || STATUS_BADGE.official;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showExtraPractice, setShowExtraPractice] = useState(false);
  const extraPractice = useExtraPractice(pathway.id, showExtraPractice);
  const theme = getCategoryTheme(pathway);

  const { data: communityData } = useQuery<{
    stats: Record<string, { total: number; correctRate: number; label: string }>;
  }>({
    queryKey: ["community-stats"],
    queryFn: () => api.pathways.communityStats(),
    staleTime: 5 * 60_000,
  });
  const communityDiff = communityData?.stats[pathway.id];

  const shareMut = useMutation({
    mutationFn: () => api.pathways.share(pathway.id),
    onSuccess: (data: { shareToken: string }) => {
      const base = import.meta.env.BASE_URL ?? "/";
      const url = `${window.location.origin}${base}pathways/shared/${data.shareToken}`;
      navigator.clipboard.writeText(url).then(() => {
        setCopied(true);
        toast.success("Share link copied to clipboard");
        setTimeout(() => setCopied(false), 2500);
      }).catch(() => {
        toast.success(`Share link: ${url}`);
      });
    },
    onError: () => toast.error("Failed to generate share link"),
  });
  const submitMut = useMutation({
    mutationFn: () => api.pathways.submitPathwayForReview(pathway.id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["pathways"] });
      toast.success(
        data.autoApproved
          ? "Your verified pathway is now available in Discovery."
          : "Submitted for admin review. You'll see it in Discovery once approved.",
      );
    },
    onError: (error: Error) => toast.error(error.message || "Unable to submit pathway for review"),
  });

  // Hero card for the featured pathway
  if (featured) {
    return (
      <div className="col-span-full bg-gradient-to-r from-[#D1A84B]/15 to-[#070B14] border border-[#D1A84B]/30 rounded-2xl overflow-hidden transition-colors hover:border-[#D1A84B]/50 group">
        {/* Header band */}
        <div className={`px-6 pt-5 pb-3 flex items-center gap-4 border-b ${theme.headerBg} ${theme.headerBorder}`}>
          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl shrink-0 ${theme.iconBg}`}>
            {theme.emoji}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#D1A84B] mb-0.5">Start here · Free</div>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${badge.cls}`}>
              {badge.label}
            </span>
          </div>
          <span className={`text-xs font-medium ${DIFFICULTY_COLOR[pathway.difficulty] || "text-[#8A9BB0]"}`}>
            {pathway.difficulty}
          </span>
        </div>

        <div className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex-1 min-w-0">
            <h3 className="text-white font-bold text-xl mb-2 group-hover:text-[#D1A84B] transition-colors">
              {pathway.title}
            </h3>
            <p className="text-[#8A9BB0] text-sm leading-relaxed mb-3 line-clamp-2">
              {pathway.description}
            </p>
            <div className="flex items-center gap-4 text-xs text-[#8A9BB0]">
              <span className="flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5" /> {pathway.lessonCount} steps
              </span>
              <span className="flex items-center gap-1">
                <Star className="w-3.5 h-3.5" /> {pathway.moduleCount} modules
              </span>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <Link
              to={`/pathways/${pathway.id}`}
              className="flex items-center gap-2 px-6 py-3 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-bold text-sm transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" /> Start Pathway
            </Link>
            <button
              onClick={() => setShowExtraPractice(true)}
              title="Extra Practice"
              className="flex items-center justify-center px-3 rounded-full border border-[#D1A84B]/30 text-[#D1A84B] hover:bg-[#D1A84B]/10 transition-colors"
            >
              <GraduationCap className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showExtraPractice && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => setShowExtraPractice(false)}
          >
            <div
              className="relative bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <button
                onClick={() => setShowExtraPractice(false)}
                className="absolute top-4 right-4 text-[#8A9BB0] hover:text-white transition-colors"
                aria-label="Close extra practice drill"
              >
                <X className="w-5 h-5" />
              </button>
              {extraPractice.isLoading ? (
                <div className="py-16 text-center text-[#8A9BB0]">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
                  Loading extra practice…
                </div>
              ) : extraPractice.isError ? (
                <div className="py-10 text-center">
                  <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-4 opacity-80" />
                  <h3 className="text-white font-bold mb-2">Couldn't load extra practice</h3>
                  <p className="text-[#8A9BB0] text-sm">
                    Something went wrong fetching this pathway's practice content. Please try again in a moment.
                  </p>
                </div>
              ) : extraPractice.hasContent ? (
                <ExtraPracticeDrill
                  title={pathway.title}
                  flashcards={extraPractice.flashcards}
                  questions={extraPractice.questions}
                  onExit={() => setShowExtraPractice(false)}
                />
              ) : (
                <div className="py-10 text-center">
                  <GraduationCap className="w-10 h-10 text-purple-400 mx-auto mb-4 opacity-60" />
                  <h3 className="text-white font-bold mb-2">No extra practice yet</h3>
                  <p className="text-[#8A9BB0] text-sm mb-6">
                    Generate AI flashcards and quiz questions based on "{pathway.title}".
                  </p>
                  <button
                    onClick={extraPractice.generate}
                    disabled={extraPractice.generating}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
                  >
                    {extraPractice.generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    {extraPractice.generating ? "Generating…" : "Generate Extra Practice"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Standard card
  return (
    <div
      className={`bg-[#0D1422] border rounded-2xl flex flex-col transition-colors group overflow-hidden ${
        pathway.status === "ai-generated" || pathway.status === "pending"
          ? "border-purple-500/20 hover:border-purple-500/40"
          : "border-[#1B2331] hover:border-[#8A9BB0]/20"
      }`}
    >
      {/* Colored header band */}
      <div className={`px-4 pt-4 pb-3 border-b flex items-center gap-3 ${theme.headerBg} ${theme.headerBorder}`}>
        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0 ${theme.iconBg}`}>
          {theme.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <span className={`text-xs font-medium ${theme.textColor}`}>
            {pathway.status === "ai-generated" ? "AI-Generated" : pathway.status === "pending" ? "Awaiting Review" : (pathway.category || "Pathway")}
          </span>
        </div>
        {/* Controls */}
        <div className="flex items-center gap-1.5">
          {communityDiff ? (
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
              communityDiff.label === "Easy" ? "text-green-400 bg-green-500/10 border-green-500/20" :
              communityDiff.label === "Moderate" ? "text-yellow-400 bg-yellow-500/10 border-yellow-500/20" :
              "text-red-400 bg-red-500/10 border-red-500/20"
            }`}>
              {communityDiff.label}
            </span>
          ) : (
            <span className={`text-xs font-medium ${DIFFICULTY_COLOR[pathway.difficulty] || "text-[#8A9BB0]"}`}>
              {pathway.difficulty}
            </span>
          )}
          {pathway.status === "ai-generated" && !confirmDelete && (
            <button
              onClick={() => shareMut.mutate()}
              disabled={shareMut.isPending}
              className={`p-1 rounded-lg transition-all ${copied ? "text-[#D1A84B] bg-[#D1A84B]/10" : "text-[#8A9BB0] hover:text-[#D1A84B] hover:bg-[#D1A84B]/10"}`}
              title="Copy share link"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onDelete && pathway.status === "ai-generated" && !confirmDelete && (
            <button
              onClick={() => setConfirmDelete(true)}
              className="p-1 rounded-lg text-[#8A9BB0] hover:text-red-400 hover:bg-red-500/10 transition-all"
              title="Delete pathway"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-5 flex flex-col flex-1">
        {/* Delete confirm */}
        {confirmDelete && (
          <div className="mb-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-between gap-2">
            <span className="text-red-300 text-xs">Delete this pathway?</span>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-1 rounded-lg text-xs text-[#8A9BB0] hover:text-white bg-[#1B2331] hover:bg-[#263041] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => onDelete?.(pathway.id)}
                className="px-2.5 py-1 rounded-lg text-xs text-white bg-red-600 hover:bg-red-700 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        <h3 className="text-white font-bold mb-2 group-hover:text-[#D1A84B] transition-colors">
          {pathway.title}
        </h3>
        <p className="text-[#8A9BB0] text-sm leading-relaxed mb-4 flex-1 line-clamp-3">
          {pathway.description}
        </p>

        {/* Meta */}
        <div className="flex items-center gap-4 text-xs text-[#8A9BB0] mb-4">
          <span className="flex items-center gap-1">
            <BookOpen className="w-3.5 h-3.5" /> {pathway.lessonCount} steps
          </span>
          <span className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5" /> {pathway.moduleCount} modules
          </span>
          {pathway.sourceFiles && pathway.sourceFiles.length > 0 && (
            <span className="text-purple-400 flex items-center gap-1 truncate max-w-[120px]" title={pathway.sourceFiles.join(", ")}>
              <Upload className="w-3 h-3 shrink-0" />
              <span className="truncate">{pathway.sourceFiles[0]}</span>
            </span>
          )}
        </div>

        {/* CTA */}
        <div className="flex gap-2">
          <Link
            to={`/pathways/${pathway.id}`}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-medium text-sm transition-colors ${
              pathway.status === "ai-generated" || pathway.status === "pending"
                ? "bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-300"
                : "bg-[#1B2331] hover:bg-[#263041] text-white"
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {pathway.status === "ai-generated" || pathway.status === "pending" ? "Study Pathway" : "Start Pathway"}
          </Link>
          {pathway.status === "ai-generated" && (
            <button
              onClick={() => submitMut.mutate()}
              disabled={submitMut.isPending}
              title="Submit to the community"
              className="flex items-center justify-center px-3 rounded-xl border border-green-500/30 text-green-400 hover:text-green-300 hover:bg-green-500/10 disabled:opacity-50 transition-colors"
            >
              {submitMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
            </button>
          )}
          <Link
            to={`/pathways/${pathway.id}/quick-review`}
            title="Quick Review"
            className="flex items-center justify-center px-3 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-[#D1A84B] hover:border-[#D1A84B]/30 transition-colors"
          >
            <Zap className="w-4 h-4" />
          </Link>
          <button
            onClick={() => setShowExtraPractice(true)}
            title="Extra Practice"
            className="flex items-center justify-center px-3 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-purple-300 hover:border-purple-500/40 transition-colors"
          >
            <GraduationCap className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showExtraPractice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setShowExtraPractice(false)}
        >
          <div
            className="relative bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={() => setShowExtraPractice(false)}
              className="absolute top-4 right-4 text-[#8A9BB0] hover:text-white transition-colors"
              aria-label="Close extra practice drill"
            >
              <X className="w-5 h-5" />
            </button>
            {extraPractice.isLoading ? (
              <div className="py-16 text-center text-[#8A9BB0]">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
                Loading extra practice…
              </div>
            ) : extraPractice.isError ? (
              <div className="py-10 text-center">
                <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-4 opacity-80" />
                <h3 className="text-white font-bold mb-2">Couldn't load extra practice</h3>
                <p className="text-[#8A9BB0] text-sm">
                  Something went wrong fetching this pathway's practice content. Please try again in a moment.
                </p>
              </div>
            ) : extraPractice.hasContent ? (
              <ExtraPracticeDrill
                title={pathway.title}
                flashcards={extraPractice.flashcards}
                questions={extraPractice.questions}
                onExit={() => setShowExtraPractice(false)}
              />
            ) : (
              <div className="py-10 text-center">
                <GraduationCap className="w-10 h-10 text-purple-400 mx-auto mb-4 opacity-60" />
                <h3 className="text-white font-bold mb-2">No extra practice yet</h3>
                <p className="text-[#8A9BB0] text-sm mb-6">
                  Generate AI flashcards and quiz questions based on "{pathway.title}".
                </p>
                <button
                  onClick={extraPractice.generate}
                  disabled={extraPractice.generating}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
                >
                  {extraPractice.generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {extraPractice.generating ? "Generating…" : "Generate Extra Practice"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Non-terminal / terminal statuses the generation status endpoint is known to return.
// Anything else is treated as an unexpected failure instead of being polled forever.
const KNOWN_GENERATION_STATUSES = new Set([
  "queued", "extracting_text", "analyzing_structure", "building_lessons", "generating_quizzes", "ready", "error",
]);

interface ActiveGeneration {
  id: string;
  status: string;
  error?: string;
  pathwayId?: string;
}

function AddContentModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, login } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"file" | "prompt">("file");
  const [file, setFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [generateExtraPractice, setGenerateExtraPractice] = useState(false);
  const [activeGen, setActiveGen] = useState<ActiveGeneration | null>(null);
  const genStartedAtRef = useRef<number>(0);

  // Poll generation status. Stops automatically when the modal unmounts (e.g. it was
  // closed or the page was navigated away from) via the effect cleanup below.
  useEffect(() => {
    if (!activeGen) return;
    if (activeGen.status === "ready" || activeGen.status === "error") return;
    if (!genStartedAtRef.current) genStartedAtRef.current = Date.now();

    let cancelled = false;

    const poll = async () => {
      // Watchdog: server bounds generation; if we're still churning well past that,
      // stop and surface an error instead of polling indefinitely.
      if (Date.now() - genStartedAtRef.current > 6 * 60_000) {
        if (!cancelled) {
          setActiveGen(prev => prev ? { ...prev, status: "error", error: "Generation is taking longer than expected. Check back on the Pathways page." } : null);
        }
        return;
      }
      try {
        const data: any = await api.generation.status(activeGen.id);
        if (cancelled) return;
        const status = typeof data?.status === "string" ? data.status : "";
        if (!KNOWN_GENERATION_STATUSES.has(status)) {
          setActiveGen(prev => prev ? { ...prev, status: "error", error: `Unexpected generation status: ${status || "unknown"}` } : null);
          return;
        }
        setActiveGen(prev =>
          prev ? { ...prev, status, pathwayId: data.pathwayId ?? prev.pathwayId, error: data.error } : null
        );
      } catch {
        if (!cancelled) {
          setActiveGen(prev => prev ? { ...prev, status: "error", error: "Lost connection to server." } : null);
        }
      }
    };

    const interval = setInterval(poll, 1200);
    poll();
    return () => { cancelled = true; clearInterval(interval); };
  }, [activeGen?.id, activeGen?.status]);

  // React to terminal states once they land.
  useEffect(() => {
    if (!activeGen) return;
    if (activeGen.status === "ready") {
      queryClient.invalidateQueries({ queryKey: ["pathways"] });
      toast.success("Pathway generated!");
      onClose();
      if (activeGen.pathwayId) navigate(`/pathways/${activeGen.pathwayId}`);
      return;
    }
    if (activeGen.status === "error") {
      toast.error(activeGen.error || "Generation failed");
      setBusy(false);
      return;
    }
    setStatusMsg(activeGen.status.replace(/_/g, " "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGen?.status]);

  const handleGenerate = async () => {
    if (mode === "file" && !file) {
      toast.error("Choose a file to upload, or switch to prompt-only.");
      return;
    }
    if (mode === "prompt" && prompt.trim().length < 10) {
      toast.error("Describe the topic in a bit more detail.");
      return;
    }

    setBusy(true);
    try {
      let fileIds: string[] | undefined;
      if (mode === "file" && file) {
        setStatusMsg("uploading file");
        const uploaded: any = await api.files.uploadDirect([file], (_source, percent) => {
          setStatusMsg(`uploading file (${percent}%)`);
        });
        const uploadedId = uploaded?.files?.[0]?.id;
        if (!uploadedId) throw new Error("Upload failed");
        setStatusMsg("reading file");
        let readable = false;
        for (let attempt = 0; attempt < 120; attempt += 1) {
          const current: any = await api.files.list();
          const stored = current?.files?.find((candidate: any) => candidate.id === uploadedId);
          if (stored?.ingestionStatus === "ready" || stored?.ingestionStatus === "partially_readable") {
            readable = true;
            break;
          }
          if (stored?.ingestionStatus === "failed") throw new Error(stored.ingestionError || "The file could not be read");
          await new Promise((resolve) => setTimeout(resolve, 1_000));
        }
        if (!readable) throw new Error("File reading timed out. You can retry it from Document Library.");
        fileIds = [uploadedId];
      }

      const body: any = { title: title.trim() || undefined, generateExtraPractice };
      if (fileIds) body.fileIds = fileIds;
      if (mode === "prompt") body.prompt = prompt.trim();

      const res: any = await api.generation.createPathway(body);
      const generationId = res?.generationId;
      if (!generationId || typeof generationId !== "string") {
        throw new Error("Server did not return a valid generation ID. Please try again.");
      }
      setStatusMsg("queued");
      genStartedAtRef.current = Date.now();
      setActiveGen({ id: generationId, status: "queued" });
    } catch (err: any) {
      const msg = err?.message || "";
      if (msg.toLowerCase().includes("unauthorized") || msg.includes("401")) {
        toast.error("You need to be logged in to generate pathways.");
      } else {
        toast.error(msg || "Could not start generation");
      }
      setBusy(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 w-full max-w-lg text-center" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-white font-bold text-lg flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-400" /> Generate a Pathway
            </h3>
            <button onClick={onClose} className="text-[#8A9BB0] hover:text-white transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <Sparkles className="w-10 h-10 text-purple-400 mx-auto mb-4" />
          <p className="text-white font-semibold mb-2">Log in to generate pathways</p>
          <p className="text-[#8A9BB0] text-sm mb-6">
            Upload your study materials or describe a topic and MAIA will build a personalized pathway for you.
          </p>
          <button
            onClick={() => { onClose(); login(); }}
            className="px-8 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium transition-colors"
          >
            Log In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={busy ? undefined : onClose}>
      <div
        className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 w-full max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-white font-bold text-lg flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-purple-400" /> Generate a Pathway
          </h3>
          {!busy && (
            <button onClick={onClose} className="text-[#8A9BB0] hover:text-white transition-colors">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="inline-flex items-center bg-[#070B14] border border-[#1B2331] rounded-xl p-1 mb-5">
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode("file")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors ${
              mode === "file" ? "bg-[#D1A84B] text-white" : "text-[#8A9BB0] hover:text-white"
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> From Upload
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode("prompt")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors ${
              mode === "prompt" ? "bg-purple-600 text-white" : "text-[#8A9BB0] hover:text-white"
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" /> From Prompt
          </button>
        </div>

        {mode === "file" ? (
          <div className="mb-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,.doc,.docx"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#1B2331] hover:border-[#D1A84B]/40 rounded-xl py-8 transition-colors"
            >
              <Upload className="w-6 h-6 text-[#8A9BB0]" />
              <span className="text-sm text-[#8A9BB0]">
                {file ? file.name : "Click to choose a PDF, slides, or notes"}
              </span>
            </button>
          </div>
        ) : (
          <div className="mb-4">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={busy}
              rows={4}
              placeholder="e.g. Create a pathway covering fluid & electrolyte imbalances for NCLEX prep"
              className="w-full bg-[#070B14] border border-[#1B2331] rounded-xl p-3 text-white text-sm placeholder:text-[#4A5568] focus:outline-none focus:border-purple-500/40 resize-none"
            />
            <p className="text-[#4A5568] text-xs mt-1">No file needed — MAIA will build the pathway from your description.</p>
          </div>
        )}

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={busy}
          placeholder="Pathway title (optional)"
          className="w-full bg-[#070B14] border border-[#1B2331] rounded-xl p-3 text-white text-sm placeholder:text-[#4A5568] focus:outline-none focus:border-[#D1A84B]/40 mb-4"
        />

        <label className="flex items-start gap-2.5 mb-5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={generateExtraPractice}
            onChange={(e) => setGenerateExtraPractice(e.target.checked)}
            disabled={busy}
            className="mt-0.5 w-4 h-4 rounded border-[#1B2331] bg-[#070B14] text-purple-600 focus:ring-purple-500/40 accent-purple-600"
          />
          <span className="text-sm text-[#8A9BB0]">
            Also generate <span className="text-white">extra practice</span> (flashcards + quiz questions) for this pathway
          </span>
        </label>

        <button
          onClick={handleGenerate}
          disabled={busy}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-60 text-white font-medium transition-colors"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {statusMsg ? `${statusMsg}…` : "Generating…"}
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" /> Generate Pathway
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export default function PathwaysPage() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [activeCategory, setActiveCategory] = useState("All");
  const [showAddContent, setShowAddContent] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get("tab");
  const tab: TeachTab =
    tabParam === "flashcards" || tabParam === "procedures" || tabParam === "drugs"
      ? tabParam
      : "pathways";
  const setTab = (t: TeachTab) =>
    setSearchParams(t === "pathways" ? {} : { tab: t }, { replace: true });

  const { data, isLoading, isError } = useQuery<{ pathways: PathwaySummary[] }>({
    queryKey: ["pathways"],
    queryFn: () => api.pathways.list(),
    staleTime: 30_000,
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.pathways.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pathways"] });
      toast.success("Pathway deleted");
    },
    onError: () => toast.error("Failed to delete pathway"),
  });

  const pathways = data?.pathways ?? [];
  const official = pathways.filter(p => p.status === "official");
  const generated = pathways.filter(p => p.status === "ai-generated" || p.status === "pending");
  const community = pathways.filter(p => p.status === "community");

  const categories = ["All", ...new Set(official.map(p => p.category).filter(Boolean))];

  const filteredOfficial = activeCategory === "All"
    ? official
    : official.filter(p => p.category === activeCategory);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
      <PageMeta
        title="Study Pathways — Bio-Sync Academy"
        description="Duolingo-style nursing courses covering cardiovascular pharmacology, therapeutic communication, and more. Learn through lessons, quizzes, and spaced repetition."
        path="/pathways"
      />
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Map className="w-8 h-8 text-[#D1A84B]" />
            Study Pathways
          </h1>
          <p className="text-[#8A9BB0] mt-1">
            Duolingo-style step-by-step mastery courses for nursing students
          </p>
        </div>
        <button
          onClick={() => setShowAddContent(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#D1A84B]/40 bg-[#D1A84B]/10 text-[#D1A84B] hover:bg-[#D1A84B]/20 font-medium text-sm transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          Add Content
        </button>
      </div>

      {showAddContent && <AddContentModal onClose={() => setShowAddContent(false)} />}

      {/* Mode switcher */}
      <div className="inline-flex items-center bg-[#0D1422] border border-[#1B2331] rounded-xl p-1 mb-8">
        <Link
          to="/nclex"
          className="px-5 py-2 rounded-lg text-[#8A9BB0] hover:text-white hover:bg-[#1B2331] text-sm font-medium transition-colors flex items-center gap-2"
        >
          <Brain className="w-4 h-4" />
          Test Me
        </Link>
        <button
          type="button"
          className="px-5 py-2 rounded-lg bg-[#D1A84B] text-white text-sm font-semibold shadow-sm flex items-center gap-2"
        >
          <Map className="w-4 h-4" />
          Teach Me
        </button>
      </div>

      {/* Teach Me sub-tabs */}
      <div className="flex gap-2 mb-8 overflow-x-auto pb-1">
        {([
          { id: "pathways", label: "Pathways", icon: Map },
          { id: "flashcards", label: "Flashcards", icon: Layers },
          { id: "procedures", label: "Procedures", icon: Stethoscope },
          { id: "drugs", label: "Drugs", icon: Pill },
        ] as const).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
              tab === id
                ? "bg-[#D1A84B] text-white"
                : "bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Flashcards tab */}
      {tab === "flashcards" && <FlashcardsPanel />}

      {/* Procedures tab */}
      {tab === "procedures" && <ProceduresPanel />}

      {/* Drugs tab */}
      {tab === "drugs" && <DrugStudyTab />}

      {/* Pathways tab */}
      {tab === "pathways" && (
      <>
      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-[#D1A84B] animate-spin" />
        </div>
      )}

      {/* Error */}
      {isError && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 text-center mb-8">
          <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-2" />
          <p className="text-red-300">Could not load pathways. Check your connection.</p>
        </div>
      )}

      {!isLoading && !isError && (
        <>
          {/* AI-Generated pathways (user's own) */}
          {isAuthenticated && generated.length > 0 && (
            <section className="mb-10">
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="w-5 h-5 text-purple-400" />
                <h2 className="text-white font-bold text-lg">Your Generated Pathways</h2>
                <span className="px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 text-xs border border-purple-500/20">
                  {generated.length}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {generated.map(p => (
                  <PathwayCard key={p.id} pathway={p} onDelete={id => deleteMut.mutate(id)} />
                ))}
              </div>
            </section>
          )}

          {/* Category filter */}
          {categories.length > 2 && (
            <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                    activeCategory === cat
                      ? "bg-[#D1A84B] text-white"
                      : "bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* Official pathway grid — featured card spans full width */}
          {filteredOfficial.length > 0 && (
            <section className="mb-10">
              {generated.length > 0 && (
                <div className="flex items-center gap-2 mb-4">
                  <Users className="w-5 h-5 text-[#D1A84B]" />
                  <h2 className="text-white font-bold text-lg">Official Pathways</h2>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredOfficial.map(p => (
                  <PathwayCard
                    key={p.id}
                    pathway={p}
                    featured={p.id === "demo" && activeCategory === "All"}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Community pathways */}
          {community.length > 0 && (
            <section className="mb-10">
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-blue-400" />
                <h2 className="text-white font-bold text-lg">Community Pathways</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {community.map(p => <PathwayCard key={p.id} pathway={p} />)}
              </div>
            </section>
          )}

          {/* Empty + Generate CTA */}
          <div className="mt-4 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 text-center">
            <h3 className="text-white font-semibold mb-2">
              {generated.length === 0 && isAuthenticated
                ? "Generate your first custom pathway"
                : "Want a pathway on a specific topic?"}
            </h3>
            <p className="text-[#8A9BB0] text-sm mb-4">
              Upload your lecture slides, textbook chapters, or syllabi — AI builds a complete study pathway with lessons and quizzes in under 30 seconds.
            </p>
            <button
              onClick={() => setShowAddContent(true)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-purple-600/10 border border-purple-500/30 text-purple-300 hover:bg-purple-600/20 text-sm font-medium transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Upload &amp; Generate
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      )}
      </>
      )}
    </div>
  );
}

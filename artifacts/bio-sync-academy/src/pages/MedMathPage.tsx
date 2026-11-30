import { useState, useCallback, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft, Droplets, Clock, Weight, FlaskConical,
  Baby, ArrowLeftRight, ShieldCheck, Target, BarChart3,
  TrendingUp, RefreshCcw, ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import PageMeta from "../components/PageMeta";
import ProblemCard from "../components/medmath/ProblemCard";
import { api, ApiError } from "../lib/api";
import type { MedMathCategory } from "../../../api-server/src/lib/medMath/types";
import type { MedMathStep } from "../../../api-server/src/lib/medMath/types";

// ─── Category metadata ────────────────────────────────────────────────────────

const CATEGORY_META: Record<
  MedMathCategory,
  { label: string; description: string; Icon: React.ElementType; color: string }
> = {
  iv_rate: {
    label: "IV Rate",
    description: "mL/hr, drop factor, flow rate",
    Icon: Droplets,
    color: "text-blue-400",
  },
  infusion_time: {
    label: "Infusion Time",
    description: "Duration from volume & rate",
    Icon: Clock,
    color: "text-purple-400",
  },
  dosage_weight: {
    label: "Dosage by Weight",
    description: "mg/kg, mcg/kg/min calculations",
    Icon: Weight,
    color: "text-emerald-400",
  },
  concentration: {
    label: "Concentration",
    description: "Drug dilutions & strengths",
    Icon: FlaskConical,
    color: "text-amber-400",
  },
  pediatric: {
    label: "Pediatric Dosing",
    description: "Weight-based dosing for kids",
    Icon: Baby,
    color: "text-pink-400",
  },
  unit_conversion: {
    label: "Unit Conversion",
    description: "mg↔mcg, oz↔mL, lb↔kg",
    Icon: ArrowLeftRight,
    color: "text-cyan-400",
  },
  safe_range: {
    label: "Safe Range",
    description: "Is the ordered dose safe?",
    Icon: ShieldCheck,
    color: "text-green-400",
  },
};

const ALL_CATEGORIES = Object.keys(CATEGORY_META) as MedMathCategory[];

const DIFFICULTY_LABELS: Record<1 | 2 | 3, string> = {
  1: "Easy",
  2: "Medium",
  3: "Hard",
};

const SESSION_LENGTH = 10;

// ─── Types ────────────────────────────────────────────────────────────────────

interface CategoryProgress {
  category: MedMathCategory;
  totalAttempts: number;
  accuracyLast10: number | null;
  currentDifficulty: 1 | 2 | 3;
}

interface Problem {
  id: string;
  category: MedMathCategory;
  difficulty: 1 | 2 | 3;
  stem: string;
  question: string;
  answerType: "numeric" | "multiple_choice";
  unit: string | null;
  options: string[] | null;
}

interface AttemptResult {
  correct: boolean;
  correctAnswer: string | number;
  unit: string | null;
  steps: MedMathStep[];
  difficultyChanged: boolean;
  newDifficulty: 1 | 2 | 3;
}

interface SessionStat {
  category: MedMathCategory;
  correct: number;
  total: number;
}

// ─── Session summary screen ───────────────────────────────────────────────────

function SessionSummary({
  stats,
  difficultyChanges,
  onRestart,
}: {
  stats: SessionStat[];
  difficultyChanges: { category: MedMathCategory; from: 1 | 2 | 3; to: 1 | 2 | 3 }[];
  onRestart: () => void;
}) {
  const total = stats.reduce((s, r) => s + r.total, 0);
  const correct = stats.reduce((s, r) => s + r.correct, 0);
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

  return (
    <div className="max-w-xl mx-auto px-4 py-10 w-full space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="text-center space-y-2">
        <div
          className={`inline-flex items-center justify-center w-20 h-20 rounded-full text-3xl font-bold mb-2
            ${pct >= 80 ? "bg-green-500/15 border border-green-500/30 text-green-300"
              : pct >= 60 ? "bg-amber-500/15 border border-amber-500/30 text-amber-300"
              : "bg-red-500/15 border border-red-500/30 text-red-300"}`}
        >
          {pct}%
        </div>
        <h2 className="text-2xl font-bold text-white">Session Complete</h2>
        <p className="text-[#8A9BB0]">
          {correct} / {total} correct
        </p>
      </div>

      {/* Category breakdown */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#8A9BB0] mb-1">Category Breakdown</p>
        {stats.map(s => {
          const meta = CATEGORY_META[s.category];
          const Icon = meta.Icon;
          const acc = s.total > 0 ? Math.round((s.correct / s.total) * 100) : null;
          return (
            <div key={s.category} className="flex items-center gap-3">
              <Icon className={`w-4 h-4 shrink-0 ${meta.color}`} />
              <span className="text-sm text-white flex-1">{meta.label}</span>
              <span className="text-sm font-mono text-[#8A9BB0]">{s.correct}/{s.total}</span>
              {acc !== null && (
                <span className={`text-xs font-semibold w-12 text-right ${acc >= 80 ? "text-green-400" : acc >= 60 ? "text-amber-400" : "text-red-400"}`}>
                  {acc}%
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Difficulty changes */}
      {difficultyChanges.length > 0 && (
        <div className="bg-[#D1A84B]/5 border border-[#D1A84B]/20 rounded-xl px-5 py-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D1A84B] mb-1">
            <TrendingUp className="w-3.5 h-3.5 inline mr-1.5" />
            Difficulty Changes
          </p>
          {difficultyChanges.map((d, i) => (
            <p key={i} className="text-sm text-[#C8D6E5]">
              <span className="font-medium text-white">{CATEGORY_META[d.category].label}</span>:{" "}
              {DIFFICULTY_LABELS[d.from]} → <span className="text-[#D1A84B] font-semibold">{DIFFICULTY_LABELS[d.to]}</span>
            </p>
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={onRestart}
          className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-[#070B14] font-semibold transition-colors"
        >
          <RefreshCcw className="w-4 h-4" />
          Practice Again
        </button>
        <Link
          to="/"
          className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:bg-[#1B2331]/60 transition-colors text-sm font-medium"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

type DrillMode = "free" | "adaptive";

export default function MedMathPage() {
  // Entry screen state
  const [mode, setMode] = useState<DrillMode>("free");
  const [progress, setProgress] = useState<CategoryProgress[]>([]);
  const [loadingProgress, setLoadingProgress] = useState(true);

  // Session state
  const [sessionActive, setSessionActive] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<MedMathCategory | null>(null);
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(1);
  const [difficultyOverride, setDifficultyOverride] = useState<1 | 2 | 3 | null>(null);
  const [adaptiveCategory, setAdaptiveCategory] = useState<MedMathCategory | null>(null);

  // Problem state
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loadingProblem, setLoadingProblem] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [authError, setAuthError] = useState(false);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);

  // Session tracking
  const [attemptCount, setAttemptCount] = useState(0);
  const [sessionStats, setSessionStats] = useState<SessionStat[]>([]);
  const [difficultyChanges, setDifficultyChanges] = useState<
    { category: MedMathCategory; from: 1 | 2 | 3; to: 1 | 2 | 3 }[]
  >([]);
  const [showSummary, setShowSummary] = useState(false);

  // Load progress on mount
  useEffect(() => {
    api.medMath.progress()
      .then((data: CategoryProgress[]) => setProgress(data))
      .catch(() => {})
      .finally(() => setLoadingProgress(false));
  }, []);

  const progressByCategory = (cat: MedMathCategory): CategoryProgress | undefined =>
    progress.find(p => p.category === cat);

  // ── Start a session ─────────────────────────────────────────────────────────

  const startSession = useCallback(
    async (category: MedMathCategory | null, overrideDiff?: 1 | 2 | 3) => {
      setSessionActive(true);
      setShowSummary(false);
      setAttemptCount(0);
      setSessionStats([]);
      setDifficultyChanges([]);
      setResult(null);
      setSubmitted(false);
      setSelectedCategory(category);
      setDifficultyOverride(overrideDiff ?? null);

      // If adaptive, pick weakest category
      let effectiveCategory = category;
      if (!category) {
        // Adaptive: pick the category with the lowest accuracy (or first untried)
        const untried = ALL_CATEGORIES.find(c => !progressByCategory(c));
        if (untried) {
          effectiveCategory = untried;
        } else {
          const sorted = [...ALL_CATEGORIES].sort((a, b) => {
            const pa = progressByCategory(a)?.accuracyLast10 ?? 0;
            const pb = progressByCategory(b)?.accuracyLast10 ?? 0;
            return pa - pb;
          });
          effectiveCategory = sorted[0] ?? "iv_rate";
        }
        setAdaptiveCategory(effectiveCategory);
      }

      // Determine starting difficulty
      const catProgress = progressByCategory(effectiveCategory!);
      const startDifficulty = overrideDiff ?? catProgress?.currentDifficulty ?? 1;
      setDifficulty(startDifficulty);

      await fetchNextProblem(effectiveCategory!, startDifficulty);
    },
    [progress],
  );

  // ── Fetch next problem ──────────────────────────────────────────────────────

  const fetchNextProblem = async (
    category: MedMathCategory,
    diff: 1 | 2 | 3,
  ) => {
    setLoadError(false);
    setAuthError(false);
    setLoadingProblem(true);
    setResult(null);
    setSubmitted(false);
    try {
      const params = new URLSearchParams({
        category,
        difficulty: String(diff),
      });
      const data = await api.medMath.problem(params.toString());
      setProblem(data);
      setStartTime(Date.now());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        toast.error("Please sign in to continue.");
        setAuthError(true);
      } else {
        toast.error("Could not load a problem. Please try again.");
      }
      setLoadError(true);
    } finally {
      setLoadingProblem(false);
    }
  };

  // ── Submit an answer ────────────────────────────────────────────────────────

  const handleSubmit = async (answer: string) => {
    if (!problem || submitting) return;
    setSubmitting(true);
    const elapsed = startTime ? Date.now() - startTime : null;
    try {
      const data: AttemptResult = await api.medMath.attempt({
        problemId: problem.id,
        answerGiven: answer,
        timeTakenMs: elapsed ?? undefined,
      });
      setResult(data);
      setSubmitted(true);

      // Update session stats
      const cat = problem.category;
      setSessionStats(prev => {
        const existing = prev.find(s => s.category === cat);
        if (existing) {
          return prev.map(s =>
            s.category === cat
              ? { ...s, correct: s.correct + (data.correct ? 1 : 0), total: s.total + 1 }
              : s,
          );
        }
        return [...prev, { category: cat, correct: data.correct ? 1 : 0, total: 1 }];
      });

      // Track difficulty changes
      if (data.difficultyChanged) {
        setDifficultyChanges(prev => [
          ...prev,
          { category: cat, from: difficulty, to: data.newDifficulty },
        ]);
        setDifficulty(data.newDifficulty);
      }

      setAttemptCount(c => c + 1);
    } catch {
      toast.error("Could not submit your answer. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Advance to next problem ─────────────────────────────────────────────────

  const handleNext = () => {
    const nextCount = attemptCount; // already incremented after submit
    if (nextCount >= SESSION_LENGTH) {
      setShowSummary(true);
      return;
    }
    const cat = selectedCategory ?? adaptiveCategory ?? "iv_rate";
    const diff = (difficultyOverride ?? difficulty) as 1 | 2 | 3;
    fetchNextProblem(cat, diff);
  };

  // ── Restart back to entry screen ────────────────────────────────────────────

  const handleRestart = () => {
    setSessionActive(false);
    setShowSummary(false);
    setProblem(null);
    setResult(null);
    setSubmitted(false);
    setAdaptiveCategory(null);
    // Refresh progress
    api.medMath.progress()
      .then((data: CategoryProgress[]) => setProgress(data))
      .catch(() => {});
  };

  // ── Session summary ─────────────────────────────────────────────────────────

  if (showSummary) {
    return (
      <>
        <PageMeta
          title="Med Math Practice — Bio-Sync Academy"
          description="Practice medication math calculations for NCLEX."
          path="/medmathquestions"
          noIndex
        />
        <SessionSummary
          stats={sessionStats}
          difficultyChanges={difficultyChanges}
          onRestart={handleRestart}
        />
      </>
    );
  }

  // ── Active practice loop ────────────────────────────────────────────────────

  if (sessionActive) {
    const cat = selectedCategory ?? adaptiveCategory;

    return (
      <>
        <PageMeta
          title="Med Math Practice — Bio-Sync Academy"
          description="Practice medication math calculations for NCLEX."
          path="/medmathquestions"
          noIndex
        />
        <div className="max-w-2xl mx-auto px-4 py-6 w-full space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <button
              onClick={handleRestart}
              className="flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm"
            >
              <ChevronLeft className="w-4 h-4" /> Exit
            </button>
            <div className="text-[#8A9BB0] text-sm">
              {attemptCount} / {SESSION_LENGTH}
            </div>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-[#1B2331] rounded-full h-2 overflow-hidden">
            <div
              className="bg-[#D1A84B] h-full rounded-full transition-all"
              style={{ width: `${(attemptCount / SESSION_LENGTH) * 100}%` }}
            />
          </div>

          {/* Adaptive banner */}
          {mode === "adaptive" && cat && (
            <div className="bg-[#D1A84B]/8 border border-[#D1A84B]/20 rounded-xl px-4 py-3 flex items-center gap-3">
              <Target className="w-4 h-4 text-[#D1A84B] shrink-0" />
              <p className="text-sm text-[#C8D6E5]">
                Adaptive mode is targeting{" "}
                <span className="text-[#D1A84B] font-semibold">{CATEGORY_META[cat].label}</span>
                {" "}— your weakest category right now.
              </p>
            </div>
          )}

          {/* Category + difficulty */}
          {cat && (
            <div className="flex items-center gap-2 flex-wrap">
              {(() => {
                const meta = CATEGORY_META[cat];
                const Icon = meta.Icon;
                return (
                  <span className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-[#1B2331] ${meta.color}`}>
                    <Icon className="w-3.5 h-3.5" />
                    {meta.label}
                  </span>
                );
              })()}
              <span className={`text-xs font-semibold px-3 py-1.5 rounded-full
                ${difficulty === 1 ? "bg-green-500/10 text-green-400"
                  : difficulty === 2 ? "bg-amber-500/10 text-amber-400"
                  : "bg-red-500/10 text-red-400"}`}>
                {DIFFICULTY_LABELS[difficulty]}
              </span>
            </div>
          )}

          {/* Problem card */}
          {loadingProblem ? (
            <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex items-center justify-center min-h-48">
              <p className="text-[#8A9BB0] text-sm">Loading problem…</p>
            </div>
          ) : loadError && authError ? (
            <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col items-center justify-center gap-4 min-h-48">
              <p className="text-[#8A9BB0] text-sm">Please sign in to continue</p>
              <Link
                to="/sign-in"
                className="px-5 py-2.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-[#070B14] font-semibold text-sm transition-colors"
              >
                Sign In
              </Link>
            </div>
          ) : loadError ? (
            <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col items-center justify-center gap-4 min-h-48">
              <p className="text-[#8A9BB0] text-sm">Couldn't load a problem</p>
              <button
                onClick={() => fetchNextProblem(
                  (selectedCategory ?? adaptiveCategory)!,
                  difficulty,
                )}
                className="px-5 py-2.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-[#070B14] font-semibold text-sm transition-colors"
              >
                Try Again
              </button>
            </div>
          ) : problem ? (
            <ProblemCard
              key={problem.id}
              stem={problem.stem}
              question={problem.question}
              answerType={problem.answerType}
              unit={problem.unit}
              options={problem.options}
              onSubmit={handleSubmit}
              result={result}
              submitted={submitted || submitting}
            />
          ) : null}

          {/* Next button */}
          {submitted && (
            <button
              onClick={handleNext}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#1B2331] hover:bg-[#243044] text-white font-medium transition-colors border border-[#1B2331]"
            >
              {attemptCount >= SESSION_LENGTH ? "See Summary" : "Next Problem"}
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </>
    );
  }

  // ── Entry screen ─────────────────────────────────────────────────────────────

  return (
    <>
      <PageMeta
        title="Med Math Practice — Bio-Sync Academy"
        description="Practice medication math calculations for NCLEX with adaptive and free-drill modes."
        path="/medmathquestions"
      />
      <div className="max-w-4xl mx-auto px-4 py-8 w-full space-y-8">
        {/* Back */}
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm"
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </Link>

        {/* Hero */}
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Med Math Practice</h1>
          <p className="text-[#8A9BB0]">
            Master medication calculations for your NCLEX exam.
          </p>
        </div>

        {/* Mode toggle */}
        <div className="flex items-center bg-[#0D1422] border border-[#1B2331] rounded-xl p-1 w-fit">
          {(["free", "adaptive"] as DrillMode[]).map(m => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                mode === m
                  ? "bg-[#D1A84B] text-[#070B14]"
                  : "text-[#8A9BB0] hover:text-white"
              }`}
            >
              {m === "free" ? "Free Drill" : "Adaptive"}
            </button>
          ))}
        </div>

        {/* Adaptive mode description + start */}
        {mode === "adaptive" && (
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 space-y-4">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-full bg-[#D1A84B]/10 border border-[#D1A84B]/20 flex items-center justify-center shrink-0">
                <Target className="w-5 h-5 text-[#D1A84B]" />
              </div>
              <div>
                <h2 className="text-white font-semibold text-lg mb-1">Adaptive Drill</h2>
                <p className="text-[#8A9BB0] text-sm leading-relaxed">
                  The system automatically picks the category where you need the most practice,
                  adjusting difficulty as you go. Great for efficient review.
                </p>
              </div>
            </div>
            <button
              onClick={() => startSession(null)}
              className="w-full py-3.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-[#070B14] font-semibold transition-colors"
            >
              Start Adaptive Session
            </button>
          </div>
        )}

        {/* Free drill: difficulty + category cards */}
        {mode === "free" && (
          <>
            {/* Difficulty override */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8A9BB0]">
                Difficulty Override
              </p>
              <div className="flex gap-2">
                {([null, 1, 2, 3] as (1 | 2 | 3 | null)[]).map(d => (
                  <button
                    key={String(d)}
                    onClick={() => setDifficultyOverride(d)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${
                      difficultyOverride === d
                        ? d === null
                          ? "bg-[#1B2331] border-[#D1A84B]/50 text-white"
                          : d === 1
                          ? "bg-green-500/20 border-green-500/50 text-green-300"
                          : d === 2
                          ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                          : "bg-red-500/20 border-red-500/50 text-red-300"
                        : "bg-transparent border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#243044]"
                    }`}
                  >
                    {d === null ? "Adaptive" : DIFFICULTY_LABELS[d]}
                  </button>
                ))}
              </div>
              {difficultyOverride === null && (
                <p className="text-xs text-[#4A5568]">
                  The system will choose difficulty based on your history.
                </p>
              )}
            </div>

            {/* Category cards */}
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8A9BB0]">
                Select a Category
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ALL_CATEGORIES.map(cat => {
                  const meta = CATEGORY_META[cat];
                  const Icon = meta.Icon;
                  const prog = progressByCategory(cat);
                  const acc = prog?.accuracyLast10;
                  const accPct = acc !== null && acc !== undefined ? Math.round(acc * 100) : null;

                  return (
                    <button
                      key={cat}
                      onClick={() => startSession(cat, difficultyOverride ?? undefined)}
                      className="group flex items-center gap-4 bg-[#0D1422] border border-[#1B2331] hover:border-[#D1A84B]/30 rounded-xl p-4 text-left transition-all hover:bg-[#0D1422]/80 hover:shadow-[0_0_20px_rgba(209,168,75,0.06)]"
                    >
                      <div className={`w-10 h-10 rounded-full bg-[#1B2331] flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform`}>
                        <Icon className={`w-5 h-5 ${meta.color}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white font-semibold text-sm mb-0.5 group-hover:text-[#D1A84B] transition-colors">
                          {meta.label}
                        </p>
                        <p className="text-[#4A5568] text-xs truncate">{meta.description}</p>
                      </div>
                      <div className="text-right shrink-0">
                        {loadingProgress ? (
                          <div className="w-10 h-4 bg-[#1B2331] rounded animate-pulse" />
                        ) : accPct !== null ? (
                          <>
                            <p className={`text-sm font-bold ${accPct >= 80 ? "text-green-400" : accPct >= 60 ? "text-amber-400" : "text-red-400"}`}>
                              {accPct}%
                            </p>
                            <p className="text-[#4A5568] text-xs flex items-center gap-0.5 justify-end">
                              <BarChart3 className="w-3 h-3" />
                              {prog?.totalAttempts ?? 0}
                            </p>
                          </>
                        ) : (
                          <p className="text-xs text-[#4A5568]">New</p>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#4A5568] group-hover:text-[#D1A84B] transition-colors shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}

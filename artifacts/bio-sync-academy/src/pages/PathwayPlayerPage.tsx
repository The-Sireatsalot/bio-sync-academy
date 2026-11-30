import PageMeta from "../components/PageMeta";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, Component, type ReactNode } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../lib/api";
import {
  ChevronLeft, ChevronRight, CheckCircle2, BookOpen,
  HelpCircle, Activity, Lock, Trophy, Sparkles, Flame, Layers, Stethoscope, X, Link2, Loader2, GraduationCap,
  BookMarked, CheckSquare, PenLine, ListChecks, Lightbulb, ArrowLeftRight, Timer, Zap, Calculator, AlertCircle,
} from "lucide-react";
import ProblemCard from "../components/medmath/ProblemCard";
import { useMaiaPageContext } from "../contexts/MaiaContext";
import FlashcardDrill from "../components/study/FlashcardDrill";
import ExtraPracticeDrill from "../components/study/ExtraPracticeDrill";
import { DECKS, type Deck } from "../data/flashcardDecks";
import { useExtraPractice } from "../hooks/useExtraPractice";
import { useReadAloud } from "../hooks/useReadAloud";
import ReadAloudBar from "../components/ReadAloudBar";
import { stripMarkdown } from "../lib/stripMarkdown";
import CompletionCertificate from "../components/CompletionCertificate";

type StepType =
  | "lesson" | "quiz" | "checkpoint"
  | "flashcard" | "true_false" | "fill_blank"
  | "drag_drop" | "case_study" | "mnemonic"
  | "summary" | "challenge" | "med_math";

interface Step {
  id: string;
  type: StepType;
  title: string;
  content?: string | null;
  question?: string | null;
  options?: string[] | null;
  correct?: number | null;
  explanation?: string | null;
  metadata?: Record<string, any> | null;
  completed?: boolean;
  lastCorrect?: boolean;
}

interface Module {
  id: string;
  title: string;
  minQuizScore: number;
  steps: Step[];
}

interface PathwayDetail {
  id: string;
  title: string;
  description: string;
  status?: string;
  userId?: string;
  modules: Module[];
}

interface ProgressResponse {
  completedSteps: string[];
  moduleScores: Record<string, { correct: number; total: number; passed: boolean }>;
  unlockedModules: string[];
  typeBreakdown?: Record<string, { correct: number; total: number }>;
}

const STEP_ICONS: Record<StepType, typeof BookOpen> = {
  lesson: BookOpen,
  quiz: HelpCircle,
  checkpoint: Trophy,
  flashcard: BookMarked,
  true_false: CheckSquare,
  fill_blank: PenLine,
  drag_drop: ArrowLeftRight,
  case_study: Stethoscope,
  mnemonic: Lightbulb,
  summary: ListChecks,
  challenge: Zap,
  med_math: Calculator,
};

// ---------------------------------------------------------------------------
// ErrorBoundary
// ---------------------------------------------------------------------------
interface EBState { hasError: boolean }
class PathwayPlayerErrorBoundary extends Component<{ children: ReactNode }, EBState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() { return { hasError: true }; }
  reset = () => { this.setState({ hasError: false }); window.location.reload(); };
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center max-w-sm px-4">
            <Activity className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-40" />
            <h2 className="text-white font-bold text-lg mb-2">Something went wrong</h2>
            <p className="text-[#8A9BB0] text-sm mb-6">
              An unexpected error occurred while loading this pathway. Refreshing usually fixes it.
            </p>
            <button
              onClick={this.reset}
              className="px-5 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white text-sm font-medium transition-colors"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function PathwayPlayerPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  // Stone-type interaction state
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [fillBlankInput, setFillBlankInput] = useState("");
  const [fillBlankCorrect, setFillBlankCorrect] = useState<boolean | null>(null);
  const [caseStudyIdx, setCaseStudyIdx] = useState(0);
  const [caseStudySelections, setCaseStudySelections] = useState<(number | null)[]>([]);
  const [dragSelected, setDragSelected] = useState<string | null>(null);
  const [dragMatched, setDragMatched] = useState<Record<string, string>>({});
  const [challengeSecsLeft, setChallengeSecsLeft] = useState<number | null>(null);
  const [showCertificate, setShowCertificate] = useState(false);
  // Med math stone state
  const [medMathSubmitted, setMedMathSubmitted] = useState(false);
  const [medMathResult, setMedMathResult] = useState<{
    correct: boolean;
    correctAnswer: number | string;
    unit: string | null;
    steps: Array<{ label: string; description: string; calculation: string; result: string }>;
  } | null>(null);
  // When true the trail is hidden and the content view fills the space
  const [contentOpen, setContentOpen] = useState(false);

  // Ref for auto-scrolling the active stone into view
  const activeStoneRef = useRef<HTMLDivElement | null>(null);

  const { data: pathway, isLoading, isError } = useQuery<PathwayDetail>({
    queryKey: ["pathway", id],
    queryFn: () => api.pathways.get(id || ""),
    enabled: !!id,
    staleTime: 15_000,
  });

  const { data: progress } = useQuery<ProgressResponse>({
    queryKey: ["pathway-progress", id],
    queryFn: () => api.pathways.progress(id || ""),
    enabled: !!id,
    staleTime: 5_000,
  });

  const progressMutation = useMutation({
    mutationFn: (vars: { stepId: string; correct?: boolean }) =>
      api.pathways.updateProgress(id || "", vars.stepId, { correct: vars.correct }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pathway", id] });
      queryClient.invalidateQueries({ queryKey: ["pathway-progress", id] });
      queryClient.invalidateQueries({ queryKey: ["review-summary"] });
    },
    onError: (err: any) => {
      setIsAnswered(false);
      setSelectedAnswer(null);
      const msg = err?.response?.data?.error || err?.message || "Failed to save answer — please try again.";
      toast.error(msg);
    },
  });

  const shareMutation = useMutation({
    mutationFn: () => api.pathways.share(id || ""),
    onSuccess: (data: { shareToken: string }) => {
      const base = import.meta.env.BASE_URL ?? "/";
      const url = `${window.location.origin}${base}pathways/shared/${data.shareToken}`;
      navigator.clipboard.writeText(url).then(() => {
        setShareCopied(true);
        toast.success("Share link copied to clipboard");
        setTimeout(() => setShareCopied(false), 2500);
      }).catch(() => {
        toast.success(`Share link: ${url}`);
      });
    },
    onError: () => toast.error("Failed to generate share link"),
  });

  // Reset all per-step / per-pathway UI state whenever the pathway id changes,
  // so a step id selected in a previously-viewed pathway never lingers into
  // the newly loaded one (it may not even exist there).
  useEffect(() => {
    setSelectedStepId(null);
    setSelectedAnswer(null);
    setIsAnswered(false);
    setIsCardFlipped(false);
    setFillBlankInput("");
    setFillBlankCorrect(null);
    setCaseStudyIdx(0);
    setCaseStudySelections([]);
    setDragSelected(null);
    setDragMatched({});
    setChallengeSecsLeft(null);
    setMedMathSubmitted(false);
    setMedMathResult(null);
    setContentOpen(false);
    setShowCertificate(false);
  }, [id]);

  const completedSteps = useMemo(() => new Set(progress?.completedSteps ?? []), [progress]);
  const unlockedModules = useMemo(() => new Set(progress?.unlockedModules ?? []), [progress]);

  const allSteps = useMemo(() => pathway?.modules.flatMap(m => m.steps) ?? [], [pathway]);
  const totalSteps = allSteps.length;
  const completedCount = allSteps.filter(s => completedSteps.has(s.id)).length;
  const progressPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;

  const initialStepId = useMemo(() => {
    if (!pathway) return null;
    for (const mod of pathway.modules) {
      if (!unlockedModules.has(mod.id) && unlockedModules.size > 0) continue;
      const nextIncomplete = mod.steps.find(s => !completedSteps.has(s.id));
      if (nextIncomplete) return nextIncomplete.id;
    }
    return pathway.modules[0]?.steps[0]?.id ?? null;
  }, [pathway, completedSteps, unlockedModules]);

  const resolvedStepId = selectedStepId ?? initialStepId;

  const [drillDeck, setDrillDeck] = useState<Deck | null>(null);
  const [showExtraPractice, setShowExtraPractice] = useState(false);
  const extraPractice = useExtraPractice(id);

  const activeStepForAudio = allSteps.find(s => s.id === resolvedStepId);
  const readAloudText = useMemo(
    () =>
      activeStepForAudio?.type === "lesson" && activeStepForAudio.content
        ? stripMarkdown(activeStepForAudio.content)
        : "",
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedStepId, activeStepForAudio?.content],
  );
  const readAloud = useReadAloud(readAloudText);

  // Shuffled right-column items for drag-drop (stable per step)
  // NOTE: must NOT reference `currentStep` here — that const is declared after the early
  // returns (line ~287) so it would be in the temporal dead zone when this memo runs.
  const shuffledDragRight = useMemo(() => {
    const step = allSteps.find(s => s.id === resolvedStepId);
    if (!step || step.type !== "drag_drop") return [] as string[];
    const pairs = (step.metadata?.pairs as Array<{ left: string; right: string }> | undefined) ?? [];
    return [...pairs.map(p => p.right)].sort(() => Math.random() - 0.5);
  }, [resolvedStepId, allSteps]);

  const activeStep = allSteps.find(s => s.id === resolvedStepId);
  const maiaContext = pathway && activeStep
    ? `I'm studying "${activeStep.title}" in the "${pathway.title}" nursing pathway. Can you explain this in a simpler way?`
    : null;
  useMaiaPageContext(maiaContext);

  useEffect(() => {
    if (!initialStepId || selectedStepId) return;
    setSelectedStepId(initialStepId);
  }, [initialStepId, selectedStepId]);

  // Escape key closes content view and returns to trail
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && contentOpen) setContentOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [contentOpen]);

  // Scroll active stone into view after resolvedStepId changes (trail mode only)
  useLayoutEffect(() => {
    if (!contentOpen && activeStoneRef.current) {
      activeStoneRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [resolvedStepId, contentOpen]);

  // ── Challenge countdown timer ─────────────────────────────────────────────
  // These hooks MUST live before the early returns to satisfy Rules of Hooks.
  // Initialize the countdown whenever the resolved step becomes a challenge —
  // including initial auto-selection on page load, which bypasses selectStep.
  useEffect(() => {
    const step = allSteps.find(s => s.id === resolvedStepId);
    if (step?.type === "challenge") {
      setChallengeSecsLeft(prev =>
        prev === null
          ? (typeof step.metadata?.timeLimit === "number" ? step.metadata.timeLimit : 30)
          : prev
      );
    } else {
      setChallengeSecsLeft(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedStepId, allSteps]);

  useEffect(() => {
    if (challengeSecsLeft === null || challengeSecsLeft <= 0 || isAnswered) return;
    const t = setTimeout(() => setChallengeSecsLeft(s => Math.max(0, (s ?? 1) - 1)), 1000);
    return () => clearTimeout(t);
  }, [challengeSecsLeft, isAnswered]);

  useEffect(() => {
    if (challengeSecsLeft !== 0 || isAnswered) return;
    const step = allSteps.find(s => s.id === resolvedStepId);
    if (step?.type === "challenge") {
      setIsAnswered(true);
      setSelectedAnswer(-1);
      progressMutation.mutate({ stepId: step.id, correct: false });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeSecsLeft]);

  // ── Completion detection ─────────────────────────────────────────────────
  const allModulesPassed = useMemo(() => {
    if (!progress?.moduleScores || !pathway || pathway.modules.length === 0) return false;
    // Require a passing score for EVERY module in the pathway, not just that
    // whichever scores happen to exist so far all passed — otherwise a
    // certificate can appear before later modules have even been attempted.
    return pathway.modules.every(mod => progress.moduleScores?.[mod.id]?.passed === true);
  }, [progress?.moduleScores, pathway]);

  useEffect(() => {
    if (!allModulesPassed || !id) return;
    const key = `cert_shown_${id}`;
    if (!localStorage.getItem(key)) {
      setShowCertificate(true);
      localStorage.setItem(key, "1");
    }
  }, [allModulesPassed, id]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <Activity className="w-10 h-10 text-[#D1A84B] animate-pulse mx-auto mb-4" />
          <p className="text-[#8A9BB0]">Loading pathway…</p>
        </div>
      </div>
    );
  }

  if (isError || !pathway) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <Lock className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-40" />
        <h2 className="text-white font-bold text-xl mb-2">Pathway not found</h2>
        <p className="text-[#8A9BB0] mb-6">This pathway doesn't exist or was removed.</p>
        <Link to="/pathways" className="text-[#D1A84B] hover:underline text-sm">← Back to Pathways</Link>
      </div>
    );
  }

  if (!resolvedStepId) {
    // The pathway query has already resolved successfully by this point (the
    // isLoading/isError/!pathway cases returned above), so a missing step id
    // here means the pathway genuinely has no resolvable step — not that
    // we're still waiting on data. Show a clear empty state instead of an
    // indefinite spinner.
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <BookOpen className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-40" />
        <h2 className="text-white font-bold text-xl mb-2">This pathway has no steps yet</h2>
        <p className="text-[#8A9BB0] mb-6">There's nothing to study here right now. Check back later or choose another pathway.</p>
        <Link to="/pathways" className="text-[#D1A84B] hover:underline text-sm">← Back to Pathways</Link>
      </div>
    );
  }

  const currentModule = pathway.modules.find(m => m.steps.some(s => s.id === resolvedStepId));
  const currentStep = currentModule?.steps.find(s => s.id === resolvedStepId);
  const currentGlobalIdx = allSteps.findIndex(s => s.id === resolvedStepId);

  const isModuleUnlocked = (moduleId: string, moduleIdx: number) => {
    if (moduleIdx === 0) return true;
    return unlockedModules.has(moduleId);
  };

  const selectStep = (mod: Module, moduleIdx: number, step: Step, openContent = true) => {
    if (!isModuleUnlocked(mod.id, moduleIdx)) {
      toast.error(`Pass the "${mod.title}" quiz above with ${mod.minQuizScore}%+ to unlock this module.`);
      return;
    }
    setSelectedStepId(step.id);
    setSelectedAnswer(null);
    setIsAnswered(false);
    // Reset all stone-type specific state
    setIsCardFlipped(false);
    setFillBlankInput("");
    setFillBlankCorrect(null);
    setCaseStudyIdx(0);
    setCaseStudySelections([]);
    setDragSelected(null);
    setDragMatched({});
    setMedMathSubmitted(false);
    setMedMathResult(null);
    const timeLimit = step.type === "challenge"
      ? (typeof step.metadata?.timeLimit === "number" ? step.metadata.timeLimit : 30)
      : null;
    setChallengeSecsLeft(timeLimit);
    if (openContent) setContentOpen(true);
  };

  const goToStepByOffset = (offset: number) => {
    const idx = currentGlobalIdx + offset;
    if (idx < 0 || idx >= allSteps.length) return;
    const target = allSteps[idx];
    const mod = pathway.modules.find(m => m.steps.some(s => s.id === target.id))!;
    const modIdx = pathway.modules.findIndex(m => m.id === mod.id);
    selectStep(mod, modIdx, target, true);
  };

  const handleContinueLesson = () => {
    if (!currentStep) return;
    progressMutation.mutate({ stepId: currentStep.id });
    if (currentGlobalIdx >= allSteps.length - 1) {
      // Final step — nothing to advance to; return to the trail.
      setContentOpen(false);
    } else {
      goToStepByOffset(1);
    }
  };

  const handleAnswer = (idx: number) => {
    if (isAnswered || !currentStep) return;
    setSelectedAnswer(idx);
    setIsAnswered(true);
    const correct = idx === currentStep.correct;
    progressMutation.mutate({ stepId: currentStep.id, correct });
    enqueueSrs(currentStep, correct);
  };

  // ── Fill-in-the-blank handler ─────────────────────────────────────────────
  const handleFillBlankSubmit = () => {
    if (!currentStep || isAnswered) return;
    const expected = (currentStep.metadata?.answer as string ?? "").toLowerCase().trim();
    const actual = fillBlankInput.toLowerCase().trim();
    const correct = actual === expected
      || (actual.length >= 3 && expected.includes(actual))
      || (expected.length >= 3 && actual.includes(expected));
    setFillBlankCorrect(correct);
    setIsAnswered(true);
    progressMutation.mutate({ stepId: currentStep.id, correct });
    enqueueSrs(currentStep, correct);
  };

  // ── Case study sub-question handler ───────────────────────────────────────
  const handleCaseStudyAnswer = (qIdx: number, ansIdx: number) => {
    if (!currentStep || caseStudySelections[qIdx] !== undefined) return;
    const qs = (currentStep.metadata?.questions as any[] | undefined) ?? [];
    const newSels = [...caseStudySelections];
    newSels[qIdx] = ansIdx;
    setCaseStudySelections(newSels);
    if (qIdx < qs.length - 1) {
      setTimeout(() => setCaseStudyIdx(qIdx + 1), 800);
    } else {
      const correctCount = qs.filter((q: any, i: number) => newSels[i] === q.correct).length;
      const correct = correctCount >= Math.ceil(qs.length / 2);
      setIsAnswered(true);
      progressMutation.mutate({ stepId: currentStep.id, correct });
      enqueueSrs(currentStep, correct);
    }
  };

  // ── Drag-and-drop handler ─────────────────────────────────────────────────
  const handleDragMatch = (leftItem: string, rightItem: string) => {
    if (!currentStep || dragMatched[leftItem]) return;
    const newMatched = { ...dragMatched, [leftItem]: rightItem };
    setDragMatched(newMatched);
    setDragSelected(null);
    const pairs = (currentStep.metadata?.pairs as Array<{ left: string; right: string }> | undefined) ?? [];
    if (Object.keys(newMatched).length === pairs.length) {
      const correct = pairs.every(p => newMatched[p.left] === p.right);
      setIsAnswered(true);
      progressMutation.mutate({ stepId: currentStep.id, correct });
    }
  };

  // ── SRS silent enqueue ───────────────────────────────────────────────────
  const enqueueSrs = (step: Step, correct: boolean) => {
    const sourceLabel = pathway.title;
    if (["quiz", "checkpoint", "true_false", "challenge"].includes(step.type)) {
      api.review.grade({
        kind: "question",
        refId: `stone:${step.id}`,
        grade: correct ? "good" : "again",
        question: step.question ?? undefined,
        options: step.options ?? undefined,
        correct: typeof step.correct === "number" ? step.correct : undefined,
        explanation: step.explanation ?? undefined,
        sourceLabel,
      }).catch(() => {});
    } else if (step.type === "fill_blank") {
      api.review.grade({
        kind: "fill_blank",
        refId: `stone:${step.id}`,
        grade: correct ? "good" : "again",
        question: step.question ?? undefined,
        back: (step.metadata?.answer as string) ?? undefined,
        sourceLabel,
      }).catch(() => {});
    } else if (step.type === "flashcard") {
      api.review.grade({
        kind: "flashcard",
        refId: `stone:${step.id}`,
        grade: correct ? "good" : "again",
        front: step.content ?? step.title,
        back: (step.metadata?.back as string) ?? undefined,
        sourceLabel,
      }).catch(() => {});
    } else if (step.type === "case_study") {
      // Case studies have multiple sub-questions; the spaced-review item can
      // only hold a single question, so re-use the first sub-question as the
      // representative prompt (same convention Quick Review already uses).
      const qs = (step.metadata?.questions as Array<{ question: string; options: string[]; correct: number; explanation?: string }> | undefined) ?? [];
      const q = qs[0];
      if (q) {
        api.review.grade({
          kind: "question",
          refId: `stone:${step.id}`,
          grade: correct ? "good" : "again",
          question: q.question,
          options: q.options,
          correct: typeof q.correct === "number" ? q.correct : undefined,
          explanation: q.explanation ?? undefined,
          sourceLabel,
        }).catch(() => {});
      }
    }
  };

  const moduleScore = currentModule ? progress?.moduleScores?.[currentModule.id] : undefined;

  // Flatten all steps with module metadata for the trail
  type FlatStep = {
    step: Step;
    mod: Module;
    modIdx: number;
    isFirstInModule: boolean;
    globalIdx: number;
  };

  const flatSteps: FlatStep[] = [];
  pathway.modules.forEach((mod, modIdx) => {
    mod.steps.forEach((step, sIdx) => {
      flatSteps.push({ step, mod, modIdx, isFirstInModule: sIdx === 0, globalIdx: flatSteps.length });
    });
  });

  const renderContentView = () => {
    if (!currentStep || !currentModule) return null;

    const canGoBack = currentGlobalIdx > 0;
    const canGoForward = currentStep.type === "lesson"
      ? true
      : isAnswered && currentGlobalIdx < totalSteps - 1;
    const isLastStep = currentGlobalIdx === totalSteps - 1;

    const renderInline = (text: string) => {
      const parts = text.split(/(\*\*[^*]+\*\*)/g);
      return parts.map((part, j) =>
        part.startsWith("**") && part.endsWith("**")
          ? <strong key={j} className="text-white font-semibold">{part.slice(2, -2)}</strong>
          : <span key={j}>{part}</span>
      );
    };

    return (
      <div className="animate-in fade-in duration-150">
        {/* Content card */}
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 md:p-8">
          {/* Step meta */}
          <div className="flex items-center gap-2 mb-5">
            {(() => { const Icon = STEP_ICONS[currentStep.type]; return <Icon className="w-5 h-5 text-[#D1A84B]" />; })()}
            <span className="text-[#8A9BB0] text-sm capitalize">{currentStep.type}</span>
            <span className="text-[#4A5568] text-sm">·</span>
            <span className="text-[#8A9BB0] text-sm">Step {currentGlobalIdx + 1} of {totalSteps}</span>
            {moduleScore && moduleScore.total > 0 && (
              <>
                <span className="text-[#4A5568] text-sm">·</span>
                <span className="text-[#8A9BB0] text-sm">Needs {currentModule.minQuizScore}%+ to advance</span>
              </>
            )}
          </div>

          <h2 className="text-xl font-bold text-white mb-5">{currentStep.title}</h2>

          {currentStep.type === "lesson" && currentStep.content && (
            <>
              <ReadAloudBar hook={readAloud} />
              <div className="prose prose-invert max-w-none">
                {currentStep.content.split("\n").map((line, i) => {
                  if (line.trim() === "") return <div key={i} className="h-2" />;
                  if (line.startsWith("# ")) {
                    return <p key={i} className="text-white font-bold text-lg mt-5 mb-2">{line.slice(2)}</p>;
                  }
                  if (line.startsWith("- ")) {
                    return <p key={i} className="text-[#8A9BB0] pl-4 my-1">• {renderInline(line.slice(2))}</p>;
                  }
                  const isBoldOnly = /^\*\*[^*]+\*\*$/.test(line.trim());
                  if (isBoldOnly) {
                    return <p key={i} className="text-white font-semibold mt-4 mb-1">{line.replace(/\*\*/g, "")}</p>;
                  }
                  return <p key={i} className="text-[#8A9BB0] leading-relaxed">{renderInline(line)}</p>;
                })}
              </div>
              <div className="mt-7 p-4 bg-purple-600/8 border border-purple-500/20 rounded-xl flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-purple-600/20 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                  </div>
                  <div>
                    <p className="text-white text-sm font-medium">Stuck on this lesson?</p>
                    <p className="text-[#8A9BB0] text-xs">Ask MAIA to explain it a different way</p>
                  </div>
                </div>
                <Link
                  to={`/maia?context=${encodeURIComponent(`I'm studying "${currentStep.title}" in the "${pathway.title}" pathway. Can you explain this topic in a simpler way?`)}`}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-300 text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Ask MAIA
                </Link>
              </div>
            </>
          )}

          {(currentStep.type === "quiz" || currentStep.type === "checkpoint") && currentStep.question && (
            <div>
              <p className="text-white text-lg leading-relaxed mb-6">{currentStep.question}</p>
              <div className="space-y-3 mb-6">
                {currentStep.options?.map((opt, idx) => {
                  const isSelected = selectedAnswer === idx;
                  const isCorrect = idx === currentStep.correct;
                  let cls = "bg-[#070B14] border-[#1B2331] hover:border-[#D1A84B]/40 text-[#8A9BB0] hover:text-white";
                  if (isAnswered) {
                    if (isCorrect) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                    else if (isSelected) cls = "bg-red-500/10 border-red-500/40 text-red-300";
                    else cls = "bg-[#070B14] border-[#1B2331] text-[#4A5568]";
                  }
                  return (
                    <button
                      key={idx}
                      onClick={() => handleAnswer(idx)}
                      disabled={isAnswered}
                      className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-3 ${cls}`}
                    >
                      <span className="w-7 h-7 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="text-sm leading-snug">{opt}</span>
                      {isAnswered && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-400 ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {isAnswered && (
                <div className={`rounded-xl border animate-in slide-in-from-bottom-2 overflow-hidden ${
                  selectedAnswer === currentStep.correct ? "border-green-500/30" : "border-red-500/30"
                }`}>
                  <div className={`px-4 py-3 flex items-center gap-2 font-semibold text-sm ${
                    selectedAnswer === currentStep.correct ? "bg-green-500/15 text-green-300" : "bg-red-500/15 text-red-300"
                  }`}>
                    {selectedAnswer === currentStep.correct ? (
                      <><CheckCircle2 className="w-4 h-4 shrink-0" /> Correct</>
                    ) : (
                      <><X className="w-4 h-4 shrink-0" /> Incorrect — the answer was {String.fromCharCode(65 + (currentStep.correct ?? 0))}</>
                    )}
                  </div>
                  {currentStep.explanation && (
                    <div className="px-4 py-3 bg-[#070B14] text-[#C4CDD8] text-sm leading-relaxed">
                      {currentStep.explanation}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {currentStep.type === "summary" && currentStep.content && (
            <div className="prose prose-invert max-w-none">
              {currentStep.content.split("\n").map((line, i) => {
                if (line.trim() === "") return <div key={i} className="h-2" />;
                if (line.startsWith("# ")) {
                  return <p key={i} className="text-white font-bold text-lg mt-5 mb-2">{line.slice(2)}</p>;
                }
                if (line.startsWith("- ")) {
                  return (
                    <p key={i} className="text-[#8A9BB0] pl-4 my-1.5 flex items-start gap-2">
                      <span className="text-[#D1A84B] mt-0.5 shrink-0">•</span>
                      <span>{renderInline(line.slice(2))}</span>
                    </p>
                  );
                }
                const isBoldOnly = /^\*\*[^*]+\*\*$/.test(line.trim());
                if (isBoldOnly) {
                  return <p key={i} className="text-white font-semibold mt-4 mb-1">{line.replace(/\*\*/g, "")}</p>;
                }
                return <p key={i} className="text-[#8A9BB0] leading-relaxed">{renderInline(line)}</p>;
              })}
            </div>
          )}

          {currentStep.type === "summary" && !currentStep.content && (
            <div className="p-5 bg-[#070B14] border border-[#1B2331] rounded-xl flex items-start gap-3">
              <ListChecks className="w-5 h-5 text-[#D1A84B] mt-0.5 shrink-0" />
              <div>
                <p className="text-white font-medium mb-1">Key Takeaways not available for this step</p>
                <p className="text-[#8A9BB0] text-sm">Key takeaways for this step weren't generated — you can still continue.</p>
              </div>
            </div>
          )}

          {currentStep.type === "flashcard" && (
            <div>
              <button
                onClick={() => {
                  const flipping = !isCardFlipped;
                  setIsCardFlipped(flipping);
                  if (flipping && !isAnswered) {
                    setIsAnswered(true);
                    progressMutation.mutate({ stepId: currentStep.id, correct: true });
                    enqueueSrs(currentStep, true);
                  }
                }}
                className="w-full min-h-[200px] p-8 rounded-2xl border-2 border-[#D1A84B]/30 bg-[#070B14] hover:border-[#D1A84B]/60 transition-colors flex flex-col items-center justify-center gap-4 text-center"
              >
                <BookMarked className="w-6 h-6 text-[#D1A84B]" />
                <p className="text-white text-lg leading-relaxed">
                  {isCardFlipped
                    ? (currentStep.metadata?.back as string) ?? "No answer provided."
                    : currentStep.content ?? currentStep.title}
                </p>
                <span className="text-[#8A9BB0] text-xs uppercase tracking-wide">
                  {isCardFlipped ? "Answer — tap to flip back" : "Tap to reveal answer"}
                </span>
              </button>
            </div>
          )}

          {currentStep.type === "mnemonic" && (
            <div className="p-6 rounded-2xl border border-[#D1A84B]/30 bg-[#D1A84B]/5">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-[#D1A84B]/15 flex items-center justify-center shrink-0">
                  <Lightbulb className="w-5 h-5 text-[#D1A84B]" />
                </div>
                <div className="prose prose-invert max-w-none">
                  {((currentStep.content ?? (currentStep.metadata?.mnemonic as string) ?? "Memory aid not available for this step — you can still continue."))
                    .split("\n")
                    .map((line, i) =>
                      line.trim() === ""
                        ? <div key={i} className="h-2" />
                        : <p key={i} className="text-[#E8DCC0] leading-relaxed my-1">{renderInline(line)}</p>
                    )}
                </div>
              </div>
            </div>
          )}

          {currentStep.type === "true_false" && currentStep.question && (
            <div>
              <p className="text-white text-lg leading-relaxed mb-6">{currentStep.question}</p>
              <div className="grid grid-cols-2 gap-3 mb-6">
                {["True", "False"].map((label, idx) => {
                  const isSelected = selectedAnswer === idx;
                  const isCorrect = idx === currentStep.correct;
                  let cls = "bg-[#070B14] border-[#1B2331] hover:border-[#D1A84B]/40 text-[#8A9BB0] hover:text-white";
                  if (isAnswered) {
                    if (isCorrect) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                    else if (isSelected) cls = "bg-red-500/10 border-red-500/40 text-red-300";
                    else cls = "bg-[#070B14] border-[#1B2331] text-[#4A5568]";
                  }
                  return (
                    <button
                      key={label}
                      onClick={() => handleAnswer(idx)}
                      disabled={isAnswered}
                      className={`p-5 rounded-xl border-2 transition-all font-semibold text-base flex items-center justify-center gap-2 ${cls}`}
                    >
                      {label}
                      {isAnswered && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {isAnswered && (
                <div className={`rounded-xl border animate-in slide-in-from-bottom-2 overflow-hidden ${
                  selectedAnswer === currentStep.correct ? "border-green-500/30" : "border-red-500/30"
                }`}>
                  <div className={`px-4 py-3 flex items-center gap-2 font-semibold text-sm ${
                    selectedAnswer === currentStep.correct ? "bg-green-500/15 text-green-300" : "bg-red-500/15 text-red-300"
                  }`}>
                    {selectedAnswer === currentStep.correct ? (
                      <><CheckCircle2 className="w-4 h-4 shrink-0" /> Correct</>
                    ) : (
                      <><X className="w-4 h-4 shrink-0" /> Incorrect — the answer was {currentStep.correct === 0 ? "True" : "False"}</>
                    )}
                  </div>
                  {currentStep.explanation && (
                    <div className="px-4 py-3 bg-[#070B14] text-[#C4CDD8] text-sm leading-relaxed">
                      {currentStep.explanation}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {currentStep.type === "fill_blank" && currentStep.question && (
            <div>
              <p className="text-white text-lg leading-relaxed mb-6">{currentStep.question}</p>
              <div className="flex gap-3 mb-6">
                <input
                  type="text"
                  value={fillBlankInput}
                  onChange={(e) => setFillBlankInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && fillBlankInput.trim()) handleFillBlankSubmit(); }}
                  disabled={isAnswered}
                  placeholder="Type your answer…"
                  className="flex-1 px-4 py-3 rounded-xl bg-[#070B14] border-2 border-[#1B2331] focus:border-[#D1A84B]/60 focus:outline-none text-white placeholder-[#4A5568] disabled:opacity-60"
                />
                <button
                  onClick={handleFillBlankSubmit}
                  disabled={isAnswered || !fillBlankInput.trim()}
                  className="px-6 py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium text-sm transition-colors"
                >
                  Submit
                </button>
              </div>
              {isAnswered && fillBlankCorrect !== null && (
                <div className={`rounded-xl border animate-in slide-in-from-bottom-2 overflow-hidden ${
                  fillBlankCorrect ? "border-green-500/30" : "border-red-500/30"
                }`}>
                  <div className={`px-4 py-3 flex items-center gap-2 font-semibold text-sm ${
                    fillBlankCorrect ? "bg-green-500/15 text-green-300" : "bg-red-500/15 text-red-300"
                  }`}>
                    {fillBlankCorrect ? (
                      <><CheckCircle2 className="w-4 h-4 shrink-0" /> Correct</>
                    ) : (
                      <><X className="w-4 h-4 shrink-0" /> Incorrect — the answer was "{(currentStep.metadata?.answer as string) ?? ""}"</>
                    )}
                  </div>
                  {currentStep.explanation && (
                    <div className="px-4 py-3 bg-[#070B14] text-[#C4CDD8] text-sm leading-relaxed">
                      {currentStep.explanation}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {currentStep.type === "drag_drop" && (() => {
            const pairs = (currentStep.metadata?.pairs as Array<{ left: string; right: string }> | undefined) ?? [];
            if (pairs.length === 0) {
              return <p className="text-[#8A9BB0]">Matching content not available for this step.</p>;
            }
            const matchedRights = new Set(Object.values(dragMatched));
            const allMatched = Object.keys(dragMatched).length === pairs.length;
            return (
              <div>
                {currentStep.question && <p className="text-white text-lg leading-relaxed mb-2">{currentStep.question}</p>}
                <p className="text-[#8A9BB0] text-sm mb-6">Select an item on the left, then its match on the right.</p>
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="space-y-3">
                    {pairs.map((p) => {
                      const matched = !!dragMatched[p.left];
                      const matchedCorrectly = dragMatched[p.left] === p.right;
                      const isSel = dragSelected === p.left;
                      let cls = "bg-[#070B14] border-[#1B2331] hover:border-[#D1A84B]/40 text-[#8A9BB0] hover:text-white";
                      if (matched) cls = matchedCorrectly || !isAnswered
                        ? "bg-green-500/10 border-green-500/40 text-green-300"
                        : "bg-red-500/10 border-red-500/40 text-red-300";
                      else if (isSel) cls = "bg-[#D1A84B]/10 border-[#D1A84B] text-white";
                      return (
                        <button
                          key={p.left}
                          onClick={() => !matched && setDragSelected(isSel ? null : p.left)}
                          disabled={matched}
                          className={`w-full text-left p-3.5 rounded-xl border-2 transition-all text-sm leading-snug ${cls}`}
                        >
                          {p.left}
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-3">
                    {shuffledDragRight.map((right) => {
                      const used = matchedRights.has(right);
                      let cls = "bg-[#070B14] border-[#1B2331] hover:border-[#D1A84B]/40 text-[#8A9BB0] hover:text-white";
                      if (used) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                      return (
                        <button
                          key={right}
                          onClick={() => { if (!used && dragSelected) handleDragMatch(dragSelected, right); }}
                          disabled={used || !dragSelected}
                          className={`w-full text-left p-3.5 rounded-xl border-2 transition-all text-sm leading-snug disabled:cursor-not-allowed ${cls}`}
                        >
                          {right}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {isAnswered && allMatched && (
                  <div className={`rounded-xl border px-4 py-3 flex items-center gap-2 font-semibold text-sm animate-in slide-in-from-bottom-2 ${
                    pairs.every(p => dragMatched[p.left] === p.right)
                      ? "border-green-500/30 bg-green-500/15 text-green-300"
                      : "border-red-500/30 bg-red-500/15 text-red-300"
                  }`}>
                    {pairs.every(p => dragMatched[p.left] === p.right) ? (
                      <><CheckCircle2 className="w-4 h-4 shrink-0" /> All pairs matched correctly!</>
                    ) : (
                      <><X className="w-4 h-4 shrink-0" /> Some matches were incorrect — review the correct pairs: {pairs.map(p => `${p.left} → ${p.right}`).join("; ")}</>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {currentStep.type === "case_study" && (() => {
            const qs = (currentStep.metadata?.questions as Array<{ question: string; options: string[]; correct: number; explanation?: string }> | undefined) ?? [];
            const scenario = currentStep.content ?? (currentStep.metadata?.scenario as string) ?? "";
            if (qs.length === 0) {
              return <p className="text-[#8A9BB0]">Case study content not available for this step.</p>;
            }
            const done = isAnswered;
            const q = qs[Math.min(caseStudyIdx, qs.length - 1)];
            const sel = caseStudySelections[caseStudyIdx];
            const correctCount = qs.filter((qq, i) => caseStudySelections[i] === qq.correct).length;
            return (
              <div>
                {scenario && (
                  <div className="p-4 bg-[#070B14] border border-[#1B2331] rounded-xl mb-6">
                    <p className="text-[#C4CDD8] text-sm leading-relaxed whitespace-pre-line">{scenario}</p>
                  </div>
                )}
                {!done ? (
                  <div>
                    <p className="text-[#8A9BB0] text-xs uppercase tracking-wide mb-2">Question {caseStudyIdx + 1} of {qs.length}</p>
                    <p className="text-white text-lg leading-relaxed mb-5">{q.question}</p>
                    <div className="space-y-3">
                      {q.options.map((opt, idx) => {
                        const answered = sel !== undefined && sel !== null;
                        const isSelected = sel === idx;
                        const isCorrect = idx === q.correct;
                        let cls = "bg-[#070B14] border-[#1B2331] hover:border-[#D1A84B]/40 text-[#8A9BB0] hover:text-white";
                        if (answered) {
                          if (isCorrect) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                          else if (isSelected) cls = "bg-red-500/10 border-red-500/40 text-red-300";
                          else cls = "bg-[#070B14] border-[#1B2331] text-[#4A5568]";
                        }
                        return (
                          <button
                            key={idx}
                            onClick={() => handleCaseStudyAnswer(caseStudyIdx, idx)}
                            disabled={answered}
                            className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-3 ${cls}`}
                          >
                            <span className="w-7 h-7 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            <span className="text-sm leading-snug">{opt}</span>
                            {answered && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-400 ml-auto shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#1B2331] overflow-hidden animate-in slide-in-from-bottom-2">
                    <div className={`px-4 py-3 flex items-center gap-2 font-semibold text-sm ${
                      correctCount >= Math.ceil(qs.length / 2) ? "bg-green-500/15 text-green-300" : "bg-red-500/15 text-red-300"
                    }`}>
                      {correctCount >= Math.ceil(qs.length / 2)
                        ? <><CheckCircle2 className="w-4 h-4 shrink-0" /> Case complete — {correctCount} of {qs.length} correct</>
                        : <><X className="w-4 h-4 shrink-0" /> Case complete — {correctCount} of {qs.length} correct</>}
                    </div>
                    <div className="px-4 py-3 bg-[#070B14] space-y-3">
                      {qs.map((qq, i) => {
                        const selIdx = caseStudySelections[i];
                        const wasCorrect = selIdx === qq.correct;
                        const selectedLabel = selIdx !== null && selIdx !== undefined && qq.options[selIdx] !== undefined
                          ? qq.options[selIdx]
                          : "Not answered";
                        return (
                          <div key={i} className="text-sm">
                            <p className="text-[#C4CDD8] mb-0.5">{i + 1}. {qq.question}</p>
                            <p className={wasCorrect ? "text-green-300" : "text-red-300"}>
                              {wasCorrect ? `✓ Your answer: ${selectedLabel}` : `✗ Your answer: ${selectedLabel}`}
                            </p>
                            {!wasCorrect && (
                              <p className="text-green-300">Correct answer: {qq.options[qq.correct]}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {currentStep.type === "challenge" && currentStep.question && (
            <div>
              <div className={`flex items-center gap-2 mb-5 px-3 py-2 rounded-lg w-fit border text-sm font-semibold ${
                (challengeSecsLeft ?? 0) <= 5 && !isAnswered
                  ? "border-red-500/40 bg-red-500/10 text-red-300"
                  : "border-[#D1A84B]/40 bg-[#D1A84B]/10 text-[#D1A84B]"
              }`}>
                <Timer className="w-4 h-4" />
                {isAnswered ? "Time's up" : `${challengeSecsLeft ?? 0}s remaining`}
              </div>
              <p className="text-white text-lg leading-relaxed mb-6">{currentStep.question}</p>
              <div className="space-y-3 mb-6">
                {currentStep.options?.map((opt, idx) => {
                  const isSelected = selectedAnswer === idx;
                  const isCorrect = idx === currentStep.correct;
                  let cls = "bg-[#070B14] border-[#1B2331] hover:border-[#D1A84B]/40 text-[#8A9BB0] hover:text-white";
                  if (isAnswered) {
                    if (isCorrect) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                    else if (isSelected) cls = "bg-red-500/10 border-red-500/40 text-red-300";
                    else cls = "bg-[#070B14] border-[#1B2331] text-[#4A5568]";
                  }
                  return (
                    <button
                      key={idx}
                      onClick={() => handleAnswer(idx)}
                      disabled={isAnswered}
                      className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-3 ${cls}`}
                    >
                      <span className="w-7 h-7 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="text-sm leading-snug">{opt}</span>
                      {isAnswered && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-400 ml-auto shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {isAnswered && (
                <div className={`rounded-xl border animate-in slide-in-from-bottom-2 overflow-hidden ${
                  selectedAnswer === currentStep.correct ? "border-green-500/30" : "border-red-500/30"
                }`}>
                  <div className={`px-4 py-3 flex items-center gap-2 font-semibold text-sm ${
                    selectedAnswer === currentStep.correct ? "bg-green-500/15 text-green-300" : "bg-red-500/15 text-red-300"
                  }`}>
                    {selectedAnswer === currentStep.correct ? (
                      <><CheckCircle2 className="w-4 h-4 shrink-0" /> Correct</>
                    ) : selectedAnswer === -1 ? (
                      <><Timer className="w-4 h-4 shrink-0" /> Time expired — the answer was {String.fromCharCode(65 + (currentStep.correct ?? 0))}</>
                    ) : (
                      <><X className="w-4 h-4 shrink-0" /> Incorrect — the answer was {String.fromCharCode(65 + (currentStep.correct ?? 0))}</>
                    )}
                  </div>
                  {currentStep.explanation && (
                    <div className="px-4 py-3 bg-[#070B14] text-[#C4CDD8] text-sm leading-relaxed">
                      {currentStep.explanation}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {currentStep.type === "med_math" && currentStep.metadata && (() => {
            const mm = currentStep.metadata as any;
            const handleMedMathSubmit = async (answer: string) => {
              setMedMathSubmitted(true);
              try {
                // Grade server-side from pathway step metadata — the client never
                // sends the answer key, only the student's answer.
                const res = await api.medMath.gradePathwayStep(id ?? "", currentStep.id, answer);
                const gradeResult = {
                  correct: res.correct,
                  correctAnswer: res.correctAnswer,
                  unit: res.unit ?? mm.unit ?? null,
                  steps: res.steps ?? mm.steps ?? [],
                };
                setMedMathResult(gradeResult);
                setIsAnswered(true);
                progressMutation.mutate({ stepId: currentStep.id, correct: res.correct });
              } catch {
                toast.error("Failed to grade — please try again.");
                setMedMathSubmitted(false);
              }
            };
            return (
              <ProblemCard
                stem={mm.stem ?? ""}
                question={mm.question ?? ""}
                answerType={mm.answerType ?? "numeric"}
                unit={mm.unit ?? null}
                options={mm.options ?? null}
                onSubmit={handleMedMathSubmit}
                result={medMathResult}
                submitted={medMathSubmitted}
              />
            );
          })()}

          {/* Navigation bar: Back · Escape · Forward */}
          <div className="flex items-center justify-between mt-8 pt-6 border-t border-[#1B2331] gap-3">
            {/* Back */}
            <button
              onClick={() => goToStepByOffset(-1)}
              disabled={!canGoBack}
              title="Previous step"
              className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-sm"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>

            {/* Escape — return to trail */}
            <button
              onClick={() => setContentOpen(false)}
              title="Back to trail (Esc)"
              className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 transition-colors text-sm"
            >
              <X className="w-3.5 h-3.5" /> Escape
            </button>

            {/* Forward / Continue / Finish */}
            {(currentStep.type === "lesson" || currentStep.type === "summary" || currentStep.type === "mnemonic" || currentStep.type === "flashcard") ? (
              <button
                onClick={handleContinueLesson}
                className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium text-sm transition-colors"
              >
                {isLastStep
                  ? <>Finish <Trophy className="w-4 h-4" /></>
                  : (currentStep.type === "summary" || currentStep.type === "mnemonic")
                    ? <>Got it <CheckCircle2 className="w-4 h-4" /></>
                    : <>Forward <ChevronRight className="w-4 h-4" /></>}
              </button>
            ) : isAnswered ? (
              isLastStep ? (
                <button
                  onClick={() => setContentOpen(false)}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium text-sm transition-colors"
                >
                  Finish <Trophy className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={() => goToStepByOffset(1)}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium text-sm transition-colors"
                >
                  Forward <ChevronRight className="w-4 h-4" />
                </button>
              )
            ) : (
              <button
                disabled
                className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#1B2331] text-[#8A9BB0] text-sm cursor-not-allowed"
              >
                Forward <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <PathwayPlayerErrorBoundary>
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 w-full">
      <PageMeta
        title={`${pathway.title} — Study Pathway — Bio-Sync Academy`}
        description={`Study ${pathway.title} with lessons, quizzes, and AI-powered review on Bio-Sync Academy.`}
        path={`/pathways/${id}`}
      />

      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link to="/pathways" className="text-[#8A9BB0] hover:text-white transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-white truncate">{pathway.title}</h1>
          <p className="text-[#8A9BB0] text-sm truncate">{pathway.description}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {pathway.status === "ai-generated" && (
            <button
              onClick={() => shareMutation.mutate()}
              disabled={shareMutation.isPending}
              title="Copy share link"
              className={`p-2 rounded-xl border transition-all ${
                shareCopied
                  ? "border-[#D1A84B]/40 bg-[#D1A84B]/10 text-[#D1A84B]"
                  : "border-[#1B2331] bg-[#0D1422] text-[#8A9BB0] hover:border-[#D1A84B]/30 hover:text-[#D1A84B]"
              }`}
            >
              <Link2 className="w-4 h-4" />
            </button>
          )}
          <Link
            to={`/pathways/${id}/quick-review`}
            className="hidden sm:flex items-center gap-1.5 text-xs text-[#8A9BB0] hover:text-[#D1A84B] transition-colors px-2.5 py-1.5 rounded-lg border border-transparent hover:border-[#D1A84B]/20 hover:bg-[#D1A84B]/5"
            title="Quick review mode"
          >
            <Zap className="w-3.5 h-3.5" /> Quick Review
          </Link>
          <div className="text-right">
            <div className="text-white font-bold">{progressPct}%</div>
            <div className="text-[#8A9BB0] text-xs">{completedCount}/{totalSteps} steps</div>
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-2 bg-[#1B2331] rounded-full overflow-hidden mb-10">
        <div
          className="h-full bg-[#D1A84B] rounded-full transition-all"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Zig-zag stone trail — hidden while content is open */}
      <div className="relative" style={{ display: contentOpen ? "none" : undefined }}>
        {flatSteps.map((item) => {
          const { step, mod, modIdx, isFirstInModule, globalIdx } = item;
          const Icon = STEP_ICONS[step.type];
          const isActive = step.id === resolvedStepId;
          const isDone = completedSteps.has(step.id);
          const unlocked = isModuleUnlocked(mod.id, modIdx);
          const score = progress?.moduleScores?.[mod.id];

          // Odd → nudge right, even → nudge left
          const isRight = globalIdx % 2 === 1;

          return (
            <div key={step.id}>
              {/* Module divider */}
              {isFirstInModule && globalIdx > 0 && (
                <div className="flex items-center gap-3 my-6">
                  <div className="flex-1 h-px bg-[#1B2331]" />
                  <div className="flex items-center gap-2">
                    <span className="text-[#8A9BB0] text-xs font-semibold uppercase tracking-wider">
                      Module {modIdx + 1} · {mod.title}
                    </span>
                    {score && score.total > 0 && (
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${
                        score.passed
                          ? "text-green-400 border-green-500/30 bg-green-500/10"
                          : "text-[#8A9BB0] border-[#1B2331]"
                      }`}>
                        {Math.round((score.correct / score.total) * 100)}%
                      </span>
                    )}
                  </div>
                  <div className="flex-1 h-px bg-[#1B2331]" />
                </div>
              )}

              {/* First module header */}
              {isFirstInModule && globalIdx === 0 && (
                <div className="flex items-center justify-center gap-2 mb-6">
                  <span className="text-[#8A9BB0] text-xs font-semibold uppercase tracking-wider">
                    Module 1 · {mod.title}
                  </span>
                </div>
              )}

              {/* Connector line */}
              {!isFirstInModule && globalIdx > 0 && (
                <div className="flex justify-center">
                  <div className="w-px h-6 bg-[#1B2331]" />
                </div>
              )}

              {/* Stone node — label hidden, revealed on hover via tooltip title */}
              <div
                ref={isActive ? activeStoneRef : null}
                className="flex justify-center"
              >
                <div className={`transform ${isRight ? "translate-x-14" : "-translate-x-14"}`}>
                <button
                  onClick={() => selectStep(mod, modIdx, step)}
                  className="flex flex-col items-center gap-1.5 group"
                  title={step.title}
                >
                  <span
                    className={`w-14 h-14 rounded-full flex items-center justify-center border-2 shrink-0 transition-all ${
                      !unlocked
                        ? "bg-[#0D1422] border-[#1B2331] text-[#4A5568]"
                        : isDone
                        ? "bg-green-500/15 border-green-500/50 text-green-400"
                        : isActive
                        ? "bg-[#D1A84B]/15 border-[#D1A84B] text-[#D1A84B] scale-110 shadow-[0_0_0_6px_rgba(209,168,75,0.10)]"
                        : "bg-[#0D1422] border-[#8A9BB0]/30 text-[#8A9BB0] hover:border-[#D1A84B]/50 hover:text-[#D1A84B]"
                    }`}
                  >
                    {!unlocked
                      ? <Lock className="w-5 h-5" />
                      : isDone
                      ? <CheckCircle2 className="w-6 h-6" />
                      : <Icon className="w-5 h-5" />}
                  </span>
                  {/* Label — hidden by default, visible on hover */}
                  <span
                    className={`text-xs text-center leading-tight max-w-[90px] opacity-0 group-hover:opacity-100 transition-opacity duration-150 ${
                      isActive ? "text-[#D1A84B] font-medium !opacity-100" : isDone ? "text-[#4A5568]" : "text-[#8A9BB0]"
                    }`}
                  >
                    {step.title}
                  </span>
                </button>
                </div>
              </div>
            </div>
          );
        })}

        {/* Completion trophy if all done */}
        {!contentOpen && completedCount === totalSteps && totalSteps > 0 && (
          <>
            <div className="flex justify-center">
              <div className="w-px h-8 bg-[#1B2331]" />
            </div>
            <div className="flex justify-center mt-2">
              <div className="flex flex-col items-center gap-2 p-5 bg-[#D1A84B]/10 border border-[#D1A84B]/30 rounded-2xl text-center max-w-xs">
                <Trophy className="w-10 h-10 text-[#D1A84B]" />
                <p className="text-white font-bold">Pathway Complete!</p>
                <p className="text-[#8A9BB0] text-sm">You've mastered all steps. Keep reviewing with extra practice below.</p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Content view — shown when a stone is opened */}
      {contentOpen && renderContentView()}

      {/* Study tools — flashcards & procedures */}
      <div className="mt-12 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-1">
          <Layers className="w-5 h-5 text-[#D1A84B]" />
          <h3 className="text-white font-bold">Reinforce what you're learning</h3>
        </div>
        <p className="text-[#8A9BB0] text-sm mb-4">
          Drill a related flashcard deck or review a hands-on procedure without leaving your pathway.
        </p>
        <div className="flex flex-wrap gap-2 mb-4">
          {DECKS.map(deck => (
            <button
              key={deck.id}
              onClick={() => setDrillDeck(deck)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1B2331] border border-[#1B2331] text-[#8A9BB0] text-sm hover:text-white hover:border-[#D1A84B]/40 transition-colors"
            >
              <Layers className="w-3.5 h-3.5" /> {deck.title}
            </button>
          ))}
        </div>
        <Link
          to="/pathways?tab=procedures"
          className="inline-flex items-center gap-2 text-sm text-[#D1A84B] hover:text-[#e0bd6a] transition-colors font-medium"
        >
          <Stethoscope className="w-4 h-4" /> Browse the Procedures Library
          <ChevronRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Extra practice */}
      <div className="mt-6 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-1">
          <GraduationCap className="w-5 h-5 text-purple-400" />
          <h3 className="text-white font-bold">Extra Practice</h3>
        </div>
        <p className="text-[#8A9BB0] text-sm mb-4">
          Generate flashcards and quiz questions tailored to this pathway's content.
        </p>
        {extraPractice.isError ? (
          <div className="flex items-center gap-2 text-sm text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            Couldn't load extra practice for this pathway. Please try again in a moment.
          </div>
        ) : extraPractice.hasContent ? (
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setShowExtraPractice(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium transition-colors"
            >
              <Layers className="w-4 h-4" />
              Practice ({extraPractice.flashcards.length} cards, {extraPractice.questions.length} questions)
            </button>
            <button
              onClick={extraPractice.generate}
              disabled={extraPractice.generating}
              className="text-sm text-[#8A9BB0] hover:text-white transition-colors disabled:opacity-50"
            >
              {extraPractice.generating ? "Regenerating…" : "Regenerate"}
            </button>
          </div>
        ) : (
          <button
            onClick={extraPractice.generate}
            disabled={extraPractice.generating || extraPractice.isLoading}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
          >
            {extraPractice.generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {extraPractice.generating ? "Generating…" : "Generate Extra Practice"}
          </button>
        )}
      </div>

      {/* Inline flashcard drill modal */}
      {drillDeck && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setDrillDeck(null)}
        >
          <div
            className="relative bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={() => setDrillDeck(null)}
              className="absolute top-4 right-4 text-[#8A9BB0] hover:text-white transition-colors"
              aria-label="Close flashcard drill"
            >
              <X className="w-5 h-5" />
            </button>
            <FlashcardDrill deck={drillDeck} onExit={() => setDrillDeck(null)} />
          </div>
        </div>
      )}

      {/* Pathway completion certificate */}
      {showCertificate && (
        <CompletionCertificate
          pathwayId={id ?? ""}
          pathwayTitle={pathway.title}
          pathwayStatus={pathway.status}
          onClose={() => setShowCertificate(false)}
        />
      )}

      {/* Inline extra-practice drill modal */}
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
            <ExtraPracticeDrill
              title={pathway.title}
              flashcards={extraPractice.flashcards}
              questions={extraPractice.questions}
              onExit={() => setShowExtraPractice(false)}
            />
          </div>
        </div>
      )}
    </div>
    </PathwayPlayerErrorBoundary>
  );
}

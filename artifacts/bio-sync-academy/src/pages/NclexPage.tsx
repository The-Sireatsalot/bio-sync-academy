import PageMeta from "../components/PageMeta";
import { useState, useRef, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Brain, CheckCircle2, XCircle, ArrowRight, Activity,
  ThumbsUp, ThumbsDown, MessageSquare, RotateCcw, Trophy,
  ChevronDown, ChevronUp, Target, Flame, BarChart3, BookOpen, Map, Sparkles, ListFilter,
  Wand2, Lightbulb, Loader2, ShieldAlert, FileText, AlertCircle, X
} from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { useMaiaPageContext } from "../contexts/MaiaContext";
import QuestionRenderer from "../components/nclex/QuestionRenderer";
import { NGN_QUESTION_TYPES, QUESTION_TYPE_LABELS } from "../types/nclexQuestion";
import type { NclexQuestion, NgnQuestionType, QuestionAnswerResult, QuestionBreakdown } from "../types/nclexQuestion";
import { CATEGORY_LABELS, CATEGORY_SLUGS } from "../lib/nclexCategories";

const DIFFICULTIES = ["All", "Easy", "Medium", "Hard"] as const;
type Difficulty = typeof DIFFICULTIES[number];

const MULTI_STEP_TYPES = new Set<NgnQuestionType>([
  "bow-tie", "cloze", "drag-drop", "case-study", "select-all", "trend", "hotspot", "med_math",
]);

interface HistoryItem {
  id: string;
  stem: string;
  correct: boolean;
  category: string;
  difficulty: string;
  type: NgnQuestionType;
  answerSummary: string;
  correctSummary?: string;
  rationale: string;
}

interface CategoryStat {
  correct: number;
  total: number;
}

interface PersistentStats {
  totalAnswered: number;
  totalCorrect: number;
  bestStreak: number;
  categoryStats: Record<string, CategoryStat>;
  lastUpdated: number;
}

const STORAGE_KEY = "bsa_nclex_progress";
const SEEN_KEY = "bsa_nclex_seen";
const CATEGORIES_KEY = "bsa_nclex_categories";
const TYPES_KEY = "bsa_nclex_types";
const GEN_MODE_KEY = "bsa_nclex_gen_mode";
const GEN_FILES_KEY = "bsa_nclex_gen_files";

type GenMode = "topic" | "files";

function loadGenMode(): GenMode {
  try {
    const raw = localStorage.getItem(GEN_MODE_KEY);
    if (raw === "files" || raw === "topic") return raw;
  } catch {}
  return "topic";
}

function loadGenFileSelection(): string[] {
  try {
    const raw = localStorage.getItem(GEN_FILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((v) => typeof v === "string");
    }
  } catch {}
  return [];
}

function saveGenFileSelection(ids: string[]) {
  try {
    localStorage.setItem(GEN_FILES_KEY, JSON.stringify(ids));
  } catch {}
}

interface StoredFileLite {
  id: string;
  name: string;
  charCount: number;
}

type GeneratedQuestionListItem = NclexQuestion & { createdAt: string };

interface ActiveFileGen {
  id: string;
  fileIds: string[];
  status: "queued" | "extracting_text" | "generating" | "ready" | "error";
  progress: number;
  addedCount: number;
  addedQuestionIds?: string[];
  error?: string;
}

const FILE_GEN_STATUS_LABELS: Record<string, string> = {
  queued: "Queued…",
  extracting_text: "Reading your files…",
  generating: "MAIA is writing NCLEX questions…",
  ready: "Questions ready!",
  error: "Generation failed",
};

function loadSeenIds(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return new Set<string>(JSON.parse(raw));
  } catch {}
  return new Set<string>();
}

function saveSeenIds(ids: Set<string>, key: string) {
  try {
    localStorage.setItem(key, JSON.stringify([...ids]));
  } catch {}
}

function loadToggleList(key: string, fallback: string[]): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return fallback;
}

function saveToggleList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {}
}

function loadStats(key: string): PersistentStats {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    totalAnswered: 0,
    totalCorrect: 0,
    bestStreak: 0,
    categoryStats: {},
    lastUpdated: Date.now(),
  };
}

function saveStats(stats: PersistentStats, key: string) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...stats, lastUpdated: Date.now() }));
  } catch {}
}

function formatGeneratedDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

interface NclexPageProps {
  lockedCategory?: string;
  pageTitle?: string;
  storageKeySuffix?: string;
}

export default function NclexPage({ lockedCategory, pageTitle, storageKeySuffix = "" }: NclexPageProps = {}) {
  const effectiveStorageKey = STORAGE_KEY + storageKeySuffix;
  const effectiveSeenKey = SEEN_KEY + storageKeySuffix;
  const effectiveCategoriesKey = CATEGORIES_KEY + storageKeySuffix;
  const effectiveTypesKey = TYPES_KEY + storageKeySuffix;

  const [categories, setCategories] = useState<string[]>(() =>
    lockedCategory ? [lockedCategory] : loadToggleList(effectiveCategoriesKey, CATEGORY_SLUGS)
  );
  const [types, setTypes] = useState<string[]>(() => loadToggleList(effectiveTypesKey, [...NGN_QUESTION_TYPES]));
  const [difficulty, setDifficulty] = useState<Difficulty>("All");
  const [showFilters, setShowFilters] = useState(false);

  // Session state
  const [sessionAnswered, setSessionAnswered] = useState(0);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<QuestionAnswerResult | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [excludeIds, setExcludeIds] = useState<string[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [expandedHistory, setExpandedHistory] = useState<string | null>(null);
  const [rated, setRated] = useState<"up" | "down" | null>(null);
  const [activeTab, setActiveTab] = useState<"session" | "alltime">("session");

  // Persistent stats
  const [persistentStats, setPersistentStats] = useState<PersistentStats>(() => loadStats(effectiveStorageKey));

  const historyRef = useRef<HTMLDivElement>(null);
  const questionCardRef = useRef<HTMLDivElement>(null);
  const [newOnly, setNewOnly] = useState(false);
  const [generatedOnly, setGeneratedOnly] = useState(false);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => loadSeenIds(effectiveSeenKey));
  const [isExhausted, setIsExhausted] = useState(false);
  const [isNoMatch, setIsNoMatch] = useState(false);
  // Incrementing this nonce triggers a fetchNext() *after* React commits
  // the state updates from handleStartOver, so effectiveExclude is fresh.
  const [resetNonce, setResetNonce] = useState(0);

  // "Generate more" panel — AI question generation, tier-gated server-side.
  const [showGenerate, setShowGenerate] = useState(false);
  const [genTypes, setGenTypes] = useState<string[]>([]);
  const [genDifficulty, setGenDifficulty] = useState<string>("");
  const [genCategory, setGenCategory] = useState<string>("");
  const [genTopic, setGenTopic] = useState("");
  const [genCount, setGenCount] = useState(3);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genUsage, setGenUsage] = useState<{ creditsUsed: number; freeBalance: number; paidBalance: number; total: number } | null>(null);

  // "From my files" generation mode — file picker + async progress polling.
  const [genMode, setGenModeState] = useState<GenMode>(() => loadGenMode());
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>(() => loadGenFileSelection());
  const [fileGen, setFileGen] = useState<ActiveFileGen | null>(null);
  const fileGenStartedAtRef = useRef<number>(0);
  // Session filter: when set, practice only these question IDs ("Practice these questions now").
  const [sessionOnlyIds, setSessionOnlyIds] = useState<string[] | null>(null);

  // Per-question CJMM breakdown panel.
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [breakdownData, setBreakdownData] = useState<QuestionBreakdown | null>(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [breakdownError, setBreakdownError] = useState<string | null>(null);
  const [breakdownForId, setBreakdownForId] = useState<string | null>(null);

  const { isAuthenticated, loading: authLoading, user } = useAuth();
  const queryClient = useQueryClient();

  const { data: bankStats } = useQuery({
    queryKey: ["nclexBankStats"],
    queryFn: () => api.nclex.stats(),
    enabled: isAuthenticated && !authLoading,
    staleTime: 5 * 60 * 1000,
  });

  // User files — needed for the file picker and the "From: <file>" pill on
  // questions generated from uploads.
  const { data: filesData, isLoading: filesLoading } = useQuery<{ files: StoredFileLite[] }>({
    queryKey: ["files"],
    queryFn: () => api.files.list(),
    enabled: isAuthenticated && !authLoading,
    staleTime: 30_000,
  });
  const userFiles = filesData?.files ?? [];

  const [generatedOffset, setGeneratedOffset] = useState(0);
  const [generatedLibrary, setGeneratedLibrary] = useState<GeneratedQuestionListItem[]>([]);
  const {
    data: generatedPage,
    isLoading: generatedLoading,
    isFetching: generatedFetching,
  } = useQuery({
    queryKey: ["nclexGenerated", user?.id, generatedOffset],
    queryFn: () => api.nclex.generated({ limit: 20, offset: generatedOffset }),
    enabled: isAuthenticated && !authLoading,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!generatedPage) return;
    setGeneratedLibrary((previous) =>
      generatedPage.offset === 0
        ? generatedPage.questions
        : [...previous, ...generatedPage.questions],
    );
  }, [generatedPage]);

  const { data: fileCountsData, refetch: refetchFileCounts } = useQuery<{ counts: Record<string, number> }>({
    queryKey: ["nclexFileCounts"],
    queryFn: () => api.nclex.fileCounts(),
    enabled: isAuthenticated && !authLoading && showGenerate,
    staleTime: 30_000,
  });
  const fileCounts = fileCountsData?.counts ?? {};

  // In New-Only mode, merge persisted seen IDs with the session exclude list
  const effectiveExclude = newOnly
    ? [...new Set([...seenIds, ...excludeIds])]
    : excludeIds;

  const {
    data: rawQuestion,
    refetch: fetchNext,
    isFetching,
    isLoading: isQuestionLoading,
    error: questionError,
  } = useQuery({
    queryKey: ["nclexQuestion", user?.id, categories, types, difficulty, newOnly, generatedOnly, sessionOnlyIds],
    queryFn: () =>
      api.nclex.question({
        categories,
        types,
        difficulty: difficulty === "All" ? undefined : difficulty.toLowerCase(),
        exclude: effectiveExclude,
        newOnly,
        generatedOnly,
        onlyIds: sessionOnlyIds ?? undefined,
      }),
    enabled: isAuthenticated && !authLoading,
    retry: false,
    refetchOnWindowFocus: false,
  });

  // Handle bank-reset and exhausted signals from the server
  useEffect(() => {
    if (rawQuestion?.noMatch) {
      setIsNoMatch(true);
      setIsExhausted(false);
    } else if (rawQuestion?.exhausted) {
      setIsExhausted(true);
      setIsNoMatch(false);
    } else if (rawQuestion) {
      setIsExhausted(false);
      setIsNoMatch(false);
      if (rawQuestion.bankReset) {
        toast.info("You've completed all questions — starting the bank over!", { duration: 5000 });
      }
    }
  }, [rawQuestion]);

  // Deferred refetch triggered by handleStartOver — fires after React commits
  // the cleared seenIds/excludeIds, so effectiveExclude is guaranteed fresh.
  useEffect(() => {
    if (resetNonce > 0) fetchNext();
  }, [resetNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const questionData: NclexQuestion | null = rawQuestion && !rawQuestion.exhausted
    ? { ...rawQuestion, type: rawQuestion.type || "multiple-choice" }
    : null;

  const questionErrorMessage = (() => {
    if (questionError instanceof ApiError && (questionError.status === 401 || questionError.status === 403)) {
      return "Your sign-in session is still connecting. Retry in a moment.";
    }
    if (questionError instanceof ApiError && questionError.status >= 500) {
      return "The question bank is temporarily unavailable. Please retry.";
    }
    return "We couldn't load a question right now. Check your connection and retry.";
  })();

  // Expose the current NCLEX question to MAIA for "Use what I'm looking at".
  useMaiaPageContext(
    questionData?.stem
      ? `I'm working on this NCLEX practice question: "${questionData.stem}" Can you walk me through how to reason about it?`
      : null
  );

  const updatePersistentStats = useCallback((isCorrect: boolean, cat: string) => {
    setPersistentStats(prev => {
      const catKey = cat.toLowerCase();
      const existing = prev.categoryStats[catKey] || { correct: 0, total: 0 };
      const newStats: PersistentStats = {
        totalAnswered: prev.totalAnswered + 1,
        totalCorrect: prev.totalCorrect + (isCorrect ? 1 : 0),
        bestStreak: prev.bestStreak,
        categoryStats: {
          ...prev.categoryStats,
          [catKey]: {
            correct: existing.correct + (isCorrect ? 1 : 0),
            total: existing.total + 1,
          },
        },
        lastUpdated: Date.now(),
      };
      // bestStreak is updated separately via currentStreak effect
      saveStats(newStats, effectiveStorageKey);
      return newStats;
    });
  }, []);

  // Keep bestStreak in sync
  useEffect(() => {
    setPersistentStats(prev => {
      if (currentStreak > prev.bestStreak) {
        const updated = { ...prev, bestStreak: currentStreak };
        saveStats(updated, effectiveStorageKey);
        return updated;
      }
      return prev;
    });
  }, [currentStreak]);

  const handleAnswered = (result: QuestionAnswerResult) => {
    if (isRevealed || !questionData) return;
    setIsRevealed(true);
    setLastResult(result);
    setRated(null);
    setSessionAnswered(prev => prev + 1);
    if (result.correct) {
      setSessionCorrect(prev => prev + 1);
      setCurrentStreak(prev => prev + 1);
    } else {
      setCurrentStreak(0);
    }

    setExcludeIds(prev => [...prev, questionData.id]);
    if (newOnly) {
      setSeenIds(prev => {
        const next = new Set(prev);
        next.add(questionData.id);
        saveSeenIds(next, effectiveSeenKey);
        return next;
      });
    }
    setHistory(prev => [
      {
        id: questionData.id,
        stem: questionData.stem,
        correct: result.correct,
        category: questionData.category,
        difficulty: questionData.difficulty || "medium",
        type: questionData.type,
        answerSummary: result.summary,
        correctSummary: result.correctSummary,
        rationale: questionData.rationale ?? "",
      },
      ...prev,
    ]);
    updatePersistentStats(result.correct, questionData.category);

    // Missed questions get enqueued into the SM-2 review queue so they
    // resurface for spaced repetition later. Fire-and-forget — a slow or
    // failed sync should never block the local practice flow. Correct
    // answers still get graded so the queue also tracks mastery decay.
    if (isAuthenticated) {
      api.review.grade({
        kind: "question",
        refId: questionData.id,
        grade: result.correct ? "good" : "again",
        question: questionData.stem,
        explanation: questionData.rationale,
        sourceLabel: `NCLEX — ${questionData.category}`,
      }).catch(() => {
        // silently skip — SRS sync issues should not disrupt practice
      });
    }

    // Milestone toasts
    if (result.correct && (sessionCorrect + 1) % 10 === 0 && sessionCorrect + 1 > 0) {
      toast.success(`${sessionCorrect + 1} correct this session!`, { icon: "🎯" });
    }
    if (currentStreak + 1 === 5) toast.success("5-question streak!", { icon: "🔥" });
    if (currentStreak + 1 === 10) toast.success("10-question streak! On fire!", { icon: "🔥" });
  };

  const handleNext = () => {
    setSelectedKey(null);
    setLastResult(null);
    setIsRevealed(false);
    setRated(null);
    setBreakdownOpen(false);
    setBreakdownData(null);
    setBreakdownError(null);
    setBreakdownForId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    questionCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    fetchNext();
  };

  const handleRate = (rating: "up" | "down") => {
    if (rated) return;
    setRated(rating);
    if (questionData) {
      api.nclex.rateQuestion(questionData.id, rating).catch(() => {});
    }
    toast.success(rating === "up" ? "Thanks for the feedback!" : "Got it — we'll improve this.");
  };

  const [pendingFilterChange, setPendingFilterChange] = useState<(() => void) | null>(null);

  const resetQuestionState = () => {
    setSelectedKey(null);
    setLastResult(null);
    setIsRevealed(false);
    setRated(null);
  };

  const isQuestionInProgress = (): boolean => {
    if (!questionData || isRevealed) return false;
    if (MULTI_STEP_TYPES.has(questionData.type)) return true;
    return selectedKey !== null;
  };

  const withFilterGuard = (action: () => void) => {
    if (isQuestionInProgress()) {
      setPendingFilterChange(() => action);
    } else {
      action();
    }
  };

  const confirmFilterChange = () => {
    if (pendingFilterChange) {
      pendingFilterChange();
      setPendingFilterChange(null);
    }
  };

  const cancelFilterChange = () => setPendingFilterChange(null);

  const toggleGenType = (type: string) => {
    setGenTypes(prev => prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]);
  };

  const setGenMode = (mode: GenMode) => {
    setGenModeState(mode);
    try { localStorage.setItem(GEN_MODE_KEY, mode); } catch {}
  };

  const toggleFileSelection = (fileId: string) => {
    setSelectedFileIds(prev => {
      const next = prev.includes(fileId) ? prev.filter(id => id !== fileId) : [...prev, fileId];
      saveGenFileSelection(next);
      return next;
    });
  };

  // Shared error copy with the topic-generation path (credits / daily limits).
  const parseGenError = (err: any): string => {
    let message = "Failed to generate questions.";
    try {
      const parsed = JSON.parse(err.message);
      if (parsed?.creditsNeeded != null) {
        message = `Not enough credits — this action costs ${parsed.creditsNeeded} credit${parsed.creditsNeeded !== 1 ? "s" : ""} (you have ${parsed.creditsAvailable ?? 0}). Top up or upgrade your plan.`;
      } else if (parsed?.error) {
        message = parsed.error;
      }
    } catch {
      // non-JSON error body — fall back to generic message
    }
    return message;
  };

  const handleGenerateFromFiles = async (fileIds?: string[]) => {
    const ids = fileIds ?? selectedFileIds;
    const validIds = ids.filter(id => userFiles.some(f => f.id === id && f.charCount > 0));
    if (validIds.length === 0) {
      toast.error("Select at least one file with extracted text.");
      return;
    }
    setIsGenerating(true);
    try {
      const { generationId } = await api.nclex.generateFromFile({
        fileIds: validIds,
        types: genTypes.length > 0 ? genTypes : undefined,
        difficulty: genDifficulty || undefined,
        category: genCategory || undefined,
        topic: genTopic.trim() || undefined,
        count: genCount,
      });
      saveGenFileSelection(validIds);
      setSelectedFileIds(validIds);
      fileGenStartedAtRef.current = Date.now();
      setFileGen({ id: generationId, fileIds: validIds, status: "queued", progress: 0, addedCount: 0 });
    } catch (err: any) {
      toast.error(parseGenError(err));
    } finally {
      setIsGenerating(false);
    }
  };

  // Poll active file generation every 2 seconds until ready/error.
  useEffect(() => {
    if (!fileGen) return;
    if (fileGen.status === "ready" || fileGen.status === "error") return;

    let cancelled = false;
    const poll = async () => {
      // Watchdog: server bounds generation; stop polling after 6 minutes.
      if (Date.now() - fileGenStartedAtRef.current > 6 * 60_000) {
        setFileGen(prev => prev ? { ...prev, status: "error", error: "Generation took too long. Please try again." } : null);
        return;
      }
      try {
        const data = await api.nclex.generateStatus(fileGen.id);
        if (cancelled) return;
        setFileGen(prev =>
          prev ? {
            ...prev,
            status: data.status,
            progress: data.progress ?? prev.progress,
            addedCount: data.addedCount ?? prev.addedCount,
            addedQuestionIds: data.addedQuestionIds ?? prev.addedQuestionIds,
            error: data.error,
          } : null
        );
        if (data.status === "ready") {
          refetchFileCounts();
          setGeneratedOffset(0);
          queryClient.invalidateQueries({ queryKey: ["nclexGenerated", user?.id] });
        }
      } catch {
        if (!cancelled) {
          setFileGen(prev => prev ? { ...prev, status: "error", error: "Lost connection to server." } : null);
        }
      }
    };

    const interval = setInterval(poll, 2000);
    poll();
    return () => { cancelled = true; clearInterval(interval); };
  }, [fileGen?.id, fileGen?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePracticeGenerated = () => {
    if (!fileGen?.addedQuestionIds?.length) return;
    setSessionOnlyIds(fileGen.addedQuestionIds);
    setGeneratedOnly(false);
    setExcludeIds([]);
    resetQuestionState();
    setFileGen(null);
    setShowGenerate(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.success("Practicing your newly generated questions!");
  };

  const clearSessionFilter = () => {
    setSessionOnlyIds(null);
    setGeneratedOnly(false);
    setExcludeIds([]);
    setIsExhausted(false);
    resetQuestionState();
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const result = await api.nclex.generate({
        types: genTypes.length > 0 ? genTypes : undefined,
        difficulty: genDifficulty || undefined,
        category: genCategory || undefined,
        topic: genTopic.trim() || undefined,
        count: genCount,
      });
      setGenUsage(result.usage);
      toast.success(`Generated ${result.added} new question${result.added === 1 ? "" : "s"} — added to your bank.`);
      setGenTopic("");
      setGeneratedOffset(0);
      queryClient.invalidateQueries({ queryKey: ["nclexGenerated", user?.id] });
    } catch (err: any) {
      let message = "Failed to generate questions.";
      try {
        const parsed = JSON.parse(err.message);
        if (parsed?.creditsNeeded != null) {
          message = `Not enough credits — this action costs ${parsed.creditsNeeded} credit${parsed.creditsNeeded !== 1 ? "s" : ""} (you have ${parsed.creditsAvailable ?? 0}). Top up or upgrade your plan.`;
        } else if (parsed?.error) {
          message = parsed.error;
        }
      } catch {
        // non-JSON error body — fall back to generic message
      }
      toast.error(message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGeneratedFilter = () => {
    withFilterGuard(() => {
      setGeneratedOnly((previous) => !previous);
      setSessionOnlyIds(null);
      setNewOnly(false);
      setExcludeIds([]);
      setIsExhausted(false);
      setIsNoMatch(false);
      resetQuestionState();
    });
  };

  const handlePracticeGeneratedLibrary = (questionId: string) => {
    withFilterGuard(() => {
      setSessionOnlyIds([questionId]);
      setGeneratedOnly(false);
      setNewOnly(false);
      setExcludeIds([]);
      setIsExhausted(false);
      setIsNoMatch(false);
      resetQuestionState();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  const handleShowBreakdown = async () => {
    if (!questionData) return;
    if (breakdownOpen && breakdownForId === questionData.id) {
      setBreakdownOpen(false);
      return;
    }
    setBreakdownOpen(true);
    setBreakdownForId(questionData.id);
    if (breakdownForId === questionData.id && breakdownData) return; // already loaded for this question
    setBreakdownData(null);
    setBreakdownError(null);
    setBreakdownLoading(true);
    try {
      const result = await api.nclex.breakdown(questionData.id);
      setBreakdownData(result.breakdown);
    } catch (err: any) {
      let message = "Could not generate a breakdown for this question.";
      try {
        const parsed = JSON.parse(err.message);
        if (parsed?.creditsNeeded != null) {
          message = `Not enough credits — breakdown costs ${parsed.creditsNeeded} credit${parsed.creditsNeeded !== 1 ? "s" : ""} (you have ${parsed.creditsAvailable ?? 0}). Top up or upgrade.`;
        } else if (parsed?.error) {
          message = parsed.error;
        }
      } catch {
        // non-JSON error body — fall back to generic message
      }
      setBreakdownError(message);
    } finally {
      setBreakdownLoading(false);
    }
  };

  // Clicking a chip toggles it in/out of the multi-select the normal way —
  // except when exactly one item is currently isolated, in which case
  // clicking a *different* chip swaps the isolation to that one instead of
  // just adding to it. This makes "practice only this type" a single click
  // once you're already isolated on one, while still allowing multi-select
  // narrowing when several are active.
  const toggleCategory = (slug: string) => {
    setCategories(prev => {
      let next: string[];
      if (prev.includes(slug)) {
        if (prev.length === 1) return prev; // already isolated to just this one — no-op
        next = [slug]; // clicking an already-selected chip among several isolates to just it
      } else if (prev.length === 1) {
        next = [slug]; // exactly one isolated — swap isolation to the new one
      } else {
        next = [...prev, slug]; // normal additive multi-select
      }
      if (!lockedCategory) saveToggleList(effectiveCategoriesKey, next);
      return next;
    });
    resetQuestionState();
  };

  const toggleAllCategories = () => {
    const next = categories.length === CATEGORY_SLUGS.length ? [CATEGORY_SLUGS[0]] : [...CATEGORY_SLUGS];
    setCategories(next);
    if (!lockedCategory) saveToggleList(effectiveCategoriesKey, next);
    resetQuestionState();
  };

  const toggleType = (type: string) => {
    setTypes(prev => {
      let next: string[];
      if (prev.includes(type)) {
        if (prev.length === 1) return prev; // already isolated to just this one — no-op
        next = [type]; // clicking an already-selected chip among several isolates to just it
      } else if (prev.length === 1) {
        next = [type]; // exactly one isolated — swap isolation to the new one
      } else {
        next = [...prev, type]; // normal additive multi-select
      }
      saveToggleList(effectiveTypesKey, next);
      return next;
    });
    resetQuestionState();
  };

  const toggleAllTypes = () => {
    const next = types.length === NGN_QUESTION_TYPES.length ? [NGN_QUESTION_TYPES[0]] : [...NGN_QUESTION_TYPES];
    setTypes(next);
    saveToggleList(effectiveTypesKey, next);
    resetQuestionState();
  };

  const handleResetSession = () => {
    setSessionAnswered(0);
    setSessionCorrect(0);
    setCurrentStreak(0);
    setSelectedKey(null);
    setLastResult(null);
    setIsRevealed(false);
    setExcludeIds([]);
    setHistory([]);
    setRated(null);
    setIsExhausted(false);
    fetchNext();
    toast.info("Session reset");
  };

  const handleStartOver = () => {
    const cleared = new Set<string>();
    setSeenIds(cleared);
    saveSeenIds(cleared, effectiveSeenKey);
    setIsExhausted(false);
    setExcludeIds([]);
    setSelectedKey(null);
    setLastResult(null);
    setIsRevealed(false);
    setRated(null);
    // Don't call fetchNext() here — state updates are async and effectiveExclude
    // would still reflect the old seenIds. Incrementing resetNonce fires the fetch
    // via useEffect, after React has committed all state changes above.
    setResetNonce(prev => prev + 1);
    toast.success("Bank reset — enjoy fresh questions!");
  };

  const handleResetAllTime = () => {
    const cleared: PersistentStats = {
      totalAnswered: 0,
      totalCorrect: 0,
      bestStreak: 0,
      categoryStats: {},
      lastUpdated: Date.now(),
    };
    setPersistentStats(cleared);
    saveStats(cleared, effectiveStorageKey);
    handleResetSession();
    toast.info("All progress cleared");
  };

  const sessionAccuracy = sessionAnswered > 0
    ? Math.round((sessionCorrect / sessionAnswered) * 100)
    : 0;

  const allTimeAccuracy = persistentStats.totalAnswered > 0
    ? Math.round((persistentStats.totalCorrect / persistentStats.totalAnswered) * 100)
    : 0;

  const difficultyColor: Record<string, string> = {
    easy: "text-green-400 bg-green-400/10 border-green-500/20",
    medium: "text-yellow-400 bg-yellow-400/10 border-yellow-500/20",
    hard: "text-red-400 bg-red-400/10 border-red-500/20",
  };

  const accuracyColor = (pct: number) =>
    pct >= 70 ? "text-[#D1A84B]" : pct >= 50 ? "text-yellow-500" : "text-red-400";

  const accuracyBarColor = (pct: number) =>
    pct >= 70 ? "bg-[#D1A84B]" : pct >= 50 ? "bg-yellow-500" : "bg-red-400";

  // Category breakdown sorted by most practiced
  const categoryBreakdown = Object.entries(persistentStats.categoryStats)
    .map(([key, stat]) => ({
      label: key.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
      ...stat,
      accuracy: stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title={pageTitle ? `${pageTitle} — Bio-Sync Academy` : "NCLEX Practice Bank — Bio-Sync Academy"}
        description="Adaptive NCLEX question bank with 270+ questions, difficulty filters, detailed rationale, and AI-powered coaching from MAIA to accelerate exam readiness."
        path={lockedCategory ? "/pharmacology-questions" : "/nclex"}
      />
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3 mb-1">
          <Brain className="w-8 h-8 text-[#D1A84B]" />
          {pageTitle ?? "NCLEX Practice"}
        </h1>
        <div className="flex flex-wrap items-center gap-3 mt-1">
          <p className="text-[#8A9BB0]">
            {lockedCategory
              ? `${CATEGORY_LABELS[CATEGORY_SLUGS.indexOf(lockedCategory)] ?? "Pharmacology"} question bank · Free & unlimited`
              : "Adaptive question bank · Free & unlimited"}
          </p>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D1A84B]/10 border border-[#D1A84B]/25 text-[#D1A84B] text-xs font-medium">
            <Target className="w-3 h-3" /> {bankStats?.total ?? "—"} questions
          </span>
          {currentStreak >= 3 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-400 text-xs font-semibold animate-pulse">
              <Flame className="w-3 h-3" /> {currentStreak} streak
            </span>
          )}
        </div>
      </div>

      {/* Mode selector */}
      <div className="inline-flex items-center bg-[#0D1422] border border-[#1B2331] rounded-xl p-1 mb-6">
        <button
          type="button"
          className="px-5 py-2 rounded-lg bg-[#D1A84B] text-white text-sm font-semibold shadow-sm flex items-center gap-2"
        >
          <Brain className="w-4 h-4" />
          Test Me
        </button>
        <Link
          to="/pathways"
          className="px-5 py-2 rounded-lg text-[#8A9BB0] hover:text-white hover:bg-[#1B2331] text-sm font-medium transition-colors flex items-center gap-2"
        >
          <Map className="w-4 h-4" />
          Teach Me
        </Link>
      </div>

      {/* Full exam simulation entry point */}
      <Link
        to="/nclex/exam"
        className="mb-6 flex items-center justify-between gap-4 bg-[#0D1422] border border-[#D1A84B]/30 hover:border-[#D1A84B]/60 rounded-2xl px-5 py-4 transition-colors group"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#D1A84B]/10 border border-[#D1A84B]/30 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[#D1A84B]" />
          </div>
          <div>
            <div className="text-white font-semibold flex items-center gap-2">
              Full Exam Simulation
              <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#1B2331] text-[#8A9BB0] font-medium">
                Practice simulation
              </span>
            </div>
            <p className="text-sm text-[#8A9BB0]">Timed, adaptive, no going back — see how you'd fare on exam day.</p>
          </div>
        </div>
        <ArrowRight className="w-5 h-5 text-[#8A9BB0] group-hover:text-[#D1A84B] transition-colors shrink-0" />
      </Link>

      {/* Difficulty selector + New Only toggle */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className="text-[#8A9BB0] text-sm font-medium">Difficulty:</span>
        {DIFFICULTIES.map(d => (
          <button
            key={d}
            onClick={() => withFilterGuard(() => { setDifficulty(d); resetQuestionState(); })}
            className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
              difficulty === d
                ? "bg-[#D1A84B] border-[#D1A84B] text-white"
                : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40"
            }`}
          >
            {d}
          </button>
        ))}
        <div className="w-px h-5 bg-[#1B2331] mx-1" />
        <button
          onClick={() => withFilterGuard(() => {
            setNewOnly(prev => !prev);
            setIsExhausted(false);
            resetQuestionState();
            setExcludeIds([]);
          })}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
            newOnly
              ? "bg-[#D1A84B]/15 border-[#D1A84B]/50 text-[#D1A84B]"
              : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          New Only
          {newOnly && seenIds.size > 0 && (
            <span className="text-xs opacity-70 ml-0.5">({seenIds.size} seen)</span>
          )}
        </button>
        <button
          onClick={handleGeneratedFilter}
          disabled={!generatedLoading && generatedLibrary.length === 0}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
            generatedOnly
              ? "bg-purple-600/15 border-purple-500/50 text-purple-300"
              : generatedLibrary.length > 0
                ? "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40"
                : "bg-[#0D1422] border-[#1B2331] text-[#4A5568] cursor-not-allowed"
          }`}
          title={generatedLibrary.length > 0 ? "Practice only your AI-generated questions" : "Generate a question to enable this filter"}
        >
          <Sparkles className="w-3.5 h-3.5" />
          My Generated Questions
          {generatedLibrary.length > 0 && <span className="text-xs opacity-70">({generatedLibrary.length})</span>}
        </button>
        <div className="w-px h-5 bg-[#1B2331] mx-1" />
        <button
          onClick={() => setShowFilters(prev => !prev)}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
            showFilters
              ? "bg-purple-600/15 border-purple-500/50 text-purple-300"
              : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40"
          }`}
        >
          <ListFilter className="w-3.5 h-3.5" />
          Categories &amp; Types
          {((!lockedCategory && categories.length < CATEGORY_SLUGS.length) || types.length < NGN_QUESTION_TYPES.length) && (
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
          )}
        </button>
        <div className="w-px h-5 bg-[#1B2331] mx-1" />
        <button
          onClick={() => setShowGenerate(prev => !prev)}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
            showGenerate
              ? "bg-[#D1A84B]/15 border-[#D1A84B]/50 text-[#D1A84B]"
              : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40"
          }`}
        >
          <Wand2 className="w-3.5 h-3.5" />
          Generate More
        </button>
      </div>

      {/* AI generation panel */}
      {showGenerate && (
        <div className="mb-6 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-white text-sm font-semibold flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-[#D1A84B]" />
              Generate new questions with AI
            </h3>
            {genUsage && (
              <span className="text-[#8A9BB0] text-xs">
                {genUsage.total} credit{genUsage.total !== 1 ? "s" : ""} remaining
              </span>
            )}
          </div>

          {/* Mode toggle: topic-based vs file-based generation */}
          <div className="inline-flex items-center bg-[#070B14] border border-[#1B2331] rounded-xl p-1">
            <button
              type="button"
              onClick={() => setGenMode("topic")}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                genMode === "topic" ? "bg-[#D1A84B] text-white shadow-sm" : "text-[#8A9BB0] hover:text-white"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              By topic
            </button>
            <button
              type="button"
              onClick={() => setGenMode("files")}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                genMode === "files" ? "bg-[#D1A84B] text-white shadow-sm" : "text-[#8A9BB0] hover:text-white"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              From my files
            </button>
          </div>

          {/* File picker — only in "From my files" mode */}
          {genMode === "files" && (
            <div>
              <span className="text-white text-xs font-semibold uppercase tracking-wide block mb-2">
                Your uploaded files <span className="text-[#8A9BB0] font-normal normal-case">(select one or more)</span>
              </span>
              {filesLoading ? (
                <div className="flex items-center gap-2 text-[#8A9BB0] text-sm py-4 justify-center">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading your files…
                </div>
              ) : userFiles.length === 0 ? (
                <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-6 text-center">
                  <FileText className="w-8 h-8 text-[#8A9BB0]/50 mx-auto mb-2" />
                  <p className="text-[#8A9BB0] text-sm mb-3">You haven't uploaded any study materials yet.</p>
                  <Link
                    to="/files"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D1A84B]/10 border border-[#D1A84B]/40 text-[#D1A84B] hover:bg-[#D1A84B]/20 text-sm font-medium transition-colors"
                  >
                    Upload files <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 scrollbar-thin">
                  {userFiles.map(file => {
                    const noText = file.charCount === 0;
                    const checked = selectedFileIds.includes(file.id);
                    const count = fileCounts[file.id] ?? 0;
                    return (
                      <label
                        key={file.id}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
                          noText
                            ? "bg-[#070B14]/50 border-[#1B2331] opacity-50 cursor-not-allowed"
                            : checked
                            ? "bg-[#D1A84B]/10 border-[#D1A84B]/40 cursor-pointer"
                            : "bg-[#070B14] border-[#1B2331] hover:border-[#8A9BB0]/40 cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={noText}
                          onChange={() => toggleFileSelection(file.id)}
                          className="accent-[#D1A84B] w-4 h-4 shrink-0"
                        />
                        <FileText className={`w-4 h-4 shrink-0 ${checked ? "text-[#D1A84B]" : "text-[#8A9BB0]"}`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm truncate">{file.name}</p>
                          <p className="text-[#8A9BB0] text-xs">
                            {noText
                              ? "No text could be extracted — can't generate from this file"
                              : `${file.charCount.toLocaleString()} characters`}
                          </p>
                        </div>
                        {count > 0 && (
                          <span className="shrink-0 px-2 py-0.5 rounded-full bg-purple-600/10 border border-purple-500/30 text-purple-300 text-[11px] font-medium">
                            {count} question{count !== 1 ? "s" : ""} generated
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div>
            <span className="text-white text-xs font-semibold uppercase tracking-wide block mb-2">
              Question types <span className="text-[#8A9BB0] font-normal normal-case">(optional — mixes if none selected)</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {NGN_QUESTION_TYPES.map(type => {
                const active = genTypes.includes(type);
                return (
                  <button
                    key={type}
                    onClick={() => toggleGenType(type)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? "bg-[#D1A84B]/15 border-[#D1A84B]/50 text-[#D1A84B]"
                        : "bg-[#070B14] border-[#1B2331] text-[#8A9BB0] hover:text-white"
                    }`}
                  >
                    {QUESTION_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[#8A9BB0] text-xs block mb-1">Category</label>
              <select
                value={genCategory}
                onChange={(e) => setGenCategory(e.target.value)}
                className="w-full bg-[#070B14] border border-[#1B2331] rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="">Any</option>
                {CATEGORY_LABELS.map((label, i) => (
                  <option key={CATEGORY_SLUGS[i]} value={CATEGORY_SLUGS[i]}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[#8A9BB0] text-xs block mb-1">Difficulty</label>
              <select
                value={genDifficulty}
                onChange={(e) => setGenDifficulty(e.target.value)}
                className="w-full bg-[#070B14] border border-[#1B2331] rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="">Any</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="text-[#8A9BB0] text-xs block mb-1">How many (1–8)</label>
              <input
                type="number"
                min={1}
                max={8}
                value={genCount}
                onChange={(e) => setGenCount(Math.max(1, Math.min(8, Number(e.target.value) || 1)))}
                className="w-full bg-[#070B14] border border-[#1B2331] rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-[#8A9BB0] text-xs block mb-1">Topic focus (optional)</label>
            <input
              type="text"
              value={genTopic}
              onChange={(e) => setGenTopic(e.target.value)}
              placeholder="e.g. beta blockers, postpartum hemorrhage, IV fluid calculations…"
              className="w-full bg-[#070B14] border border-[#1B2331] rounded-lg px-3 py-2 text-sm text-white placeholder:text-[#8A9BB0]/60"
            />
          </div>

          {/* File-generation progress / completion banner */}
          {genMode === "files" && fileGen && (
            fileGen.status === "ready" ? (
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-green-400 text-sm font-semibold mb-2">
                    <CheckCircle2 className="w-4 h-4" />
                    {fileGen.addedCount} question{fileGen.addedCount !== 1 ? "s" : ""} added to your bank!
                  </div>
                  <button onClick={() => setFileGen(null)} className="text-[#8A9BB0] hover:text-white transition-colors shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => { setFileGen(null); handleGenerateFromFiles(fileGen.fileIds); }}
                    disabled={isGenerating}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D1A84B]/40 bg-[#D1A84B]/10 text-[#D1A84B] hover:bg-[#D1A84B]/20 disabled:opacity-60 text-sm font-medium transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Generate more from these files
                  </button>
                  {fileGen.addedQuestionIds && fileGen.addedQuestionIds.length > 0 && (
                    <button
                      onClick={handlePracticeGenerated}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 hover:bg-green-500/15 text-sm font-medium transition-colors"
                    >
                      Practice these questions now <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : fileGen.status === "error" ? (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2 text-red-400 text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{fileGen.error || "Something went wrong. Try generating again."}</span>
                </div>
                <button onClick={() => setFileGen(null)} className="text-[#8A9BB0] hover:text-white transition-colors shrink-0">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4">
                <div className="flex items-center gap-2 text-[#D1A84B] text-sm font-medium mb-2">
                  <Brain className="w-4 h-4 animate-pulse" />
                  {FILE_GEN_STATUS_LABELS[fileGen.status] || "Working…"}
                </div>
                <div className="h-2 bg-[#1B2331] rounded-full overflow-hidden mb-1.5">
                  <div
                    className="h-full bg-gradient-to-r from-[#D1A84B] to-yellow-400 rounded-full transition-all duration-700"
                    style={{ width: `${fileGen.progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#4A5568] text-xs flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> This takes about 20–40 seconds
                  </span>
                  <span className="text-[#8A9BB0] text-xs">{fileGen.progress}%</span>
                </div>
              </div>
            )
          )}

          {!(genMode === "files" && fileGen && fileGen.status !== "error") && (
            <button
              onClick={() => genMode === "files" ? handleGenerateFromFiles() : handleGenerate()}
              disabled={isGenerating || (genMode === "files" && selectedFileIds.filter(id => userFiles.some(f => f.id === id && f.charCount > 0)).length === 0)}
              className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-60 disabled:cursor-not-allowed text-white px-5 py-2.5 rounded-full font-medium text-sm transition-colors"
            >
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {isGenerating ? "Generating…" : "Generate questions"}
            </button>
          )}
          <p className="text-[#8A9BB0] text-xs">
            {genMode === "files"
              ? "Questions are generated from your selected files, tagged with their source, and added to your personal bank."
              : "New questions are added to your personal bank and will show up in regular practice."}
          </p>
        </div>
      )}

      {/* Category + type toggle filters */}
      {showFilters && (
        <div className="mb-6 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-4 space-y-4">
          {!lockedCategory && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-white text-xs font-semibold uppercase tracking-wide">Categories</span>
                <button onClick={() => withFilterGuard(toggleAllCategories)} className="text-[#D1A84B] text-xs hover:underline">
                  {categories.length === CATEGORY_SLUGS.length ? "Select one" : "Select all"}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_LABELS.map((label, i) => {
                  const slug = CATEGORY_SLUGS[i];
                  const active = categories.includes(slug);
                  return (
                    <button
                      key={slug}
                      onClick={() => withFilterGuard(() => toggleCategory(slug))}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        active
                          ? "bg-purple-600/20 border-purple-500/40 text-purple-300"
                          : "bg-[#070B14] border-[#1B2331] text-[#8A9BB0] hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-white text-xs font-semibold uppercase tracking-wide">NGN Question Types</span>
              <button onClick={() => withFilterGuard(toggleAllTypes)} className="text-[#D1A84B] text-xs hover:underline">
                {types.length === NGN_QUESTION_TYPES.length ? "Select one" : "Select all"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {NGN_QUESTION_TYPES.map(type => {
                const active = types.includes(type);
                return (
                  <button
                    key={type}
                    onClick={() => withFilterGuard(() => toggleType(type))}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? "bg-[#D1A84B]/15 border-[#D1A84B]/50 text-[#D1A84B]"
                        : "bg-[#070B14] border-[#1B2331] text-[#8A9BB0] hover:text-white"
                    }`}
                  >
                    {QUESTION_TYPE_LABELS[type]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Personal generated-question library */}
      <section className="mb-6 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-white text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D1A84B]" />
              My Generated Questions
            </h2>
            <p className="text-[#8A9BB0] text-xs mt-1">
              Revisit questions you created with MAIA and practice them whenever you like.
            </p>
          </div>
          {generatedOnly && (
            <span className="text-purple-300 text-xs font-medium">Personal bank active</span>
          )}
        </div>

        {generatedLoading && generatedLibrary.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-5 text-[#8A9BB0] text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading your generated questions…
          </div>
        ) : generatedLibrary.length === 0 ? (
          <div className="bg-[#070B14] border border-[#1B2331] rounded-xl px-4 py-5 text-center">
            <p className="text-[#8A9BB0] text-sm">You haven't generated any NCLEX questions yet.</p>
            <button
              type="button"
              onClick={() => setShowGenerate(true)}
              className="mt-3 inline-flex items-center gap-1.5 text-[#D1A84B] hover:text-white text-sm font-medium transition-colors"
            >
              Generate your first question <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {generatedLibrary.map((item) => (
              <div
                key={item.id}
                className="bg-[#070B14] border border-[#1B2331] rounded-xl px-3.5 py-3 flex flex-col md:flex-row md:items-center gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-white text-sm leading-snug line-clamp-2">{item.stem}</p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#1B2331] text-[#8A9BB0] text-[11px] capitalize">
                      {item.category}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border text-[11px] capitalize ${
                      difficultyColor[item.difficulty || "medium"] || difficultyColor.medium
                    }`}>
                      {item.difficulty || "medium"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full border border-purple-500/30 bg-purple-600/10 text-purple-300 text-[11px]">
                      {QUESTION_TYPE_LABELS[item.type] || item.type}
                    </span>
                    <span className="text-[#4A5568] text-[11px]">Created {formatGeneratedDate(item.createdAt)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handlePracticeGeneratedLibrary(item.id)}
                  className="inline-flex items-center justify-center gap-1.5 shrink-0 px-3.5 py-2 rounded-full bg-[#D1A84B]/10 border border-[#D1A84B]/40 text-[#D1A84B] hover:bg-[#D1A84B]/20 text-xs font-semibold transition-colors"
                >
                  Practice <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {generatedPage?.hasMore && (
              <button
                type="button"
                onClick={() => setGeneratedOffset((current) => current + (generatedPage.questions.length || 20))}
                disabled={generatedFetching}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/50 disabled:opacity-60 text-sm font-medium transition-colors"
              >
                {generatedFetching && <Loader2 className="w-4 h-4 animate-spin" />}
                {generatedFetching ? "Loading more…" : "Load more generated questions"}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Session filter notice — practicing only newly generated questions */}
      {sessionOnlyIds && (
        <div className="mb-4 flex items-center justify-between gap-3 bg-[#D1A84B]/10 border border-[#D1A84B]/30 rounded-xl px-4 py-2.5">
          <span className="text-[#D1A84B] text-sm font-medium flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Practicing your {sessionOnlyIds.length} newly generated question{sessionOnlyIds.length !== 1 ? "s" : ""}
          </span>
          <button
            onClick={clearSessionFilter}
            className="inline-flex items-center gap-1 text-[#8A9BB0] hover:text-white text-xs font-medium transition-colors"
          >
            <X className="w-3.5 h-3.5" /> Back to full bank
          </button>
        </div>
      )}

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        {/* LEFT: Question area */}
        <div ref={questionCardRef}>
          {questionData ? (
            <div className="space-y-4 animate-in fade-in">
              {/* Question card */}
              <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 md:p-8">
                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <span className="px-3 py-1 bg-[#1B2331] text-[#8A9BB0] text-xs font-medium rounded-full capitalize">
                    {questionData.category}
                  </span>
                  {questionData.difficulty && (
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium border capitalize ${
                      difficultyColor[questionData.difficulty] || difficultyColor.medium
                    }`}>
                      {questionData.difficulty}
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium border border-purple-500/30 bg-purple-600/10 text-purple-300">
                    {QUESTION_TYPE_LABELS[questionData.type]}
                  </span>
                  {questionData.sourceFileIds && questionData.sourceFileIds.length > 0 && (() => {
                    const names = questionData.sourceFileIds
                      .map(id => userFiles.find(f => f.id === id)?.name)
                      .filter((n): n is string => !!n);
                    if (names.length === 0) return null;
                    return (
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border border-[#1B2331] bg-[#070B14] text-[#8A9BB0]"
                        title={names.join(", ")}
                      >
                        <FileText className="w-3 h-3" />
                        From: {names[0]}{names.length > 1 ? ` +${names.length - 1}` : ""}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-lg md:text-xl text-white font-medium leading-relaxed">
                  {questionData.stem}
                </p>
              </div>

              {/* Per-type answer UI */}
              <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 md:p-8">
                <QuestionRenderer
                  key={questionData.id}
                  question={questionData}
                  isRevealed={isRevealed}
                  selectedKey={selectedKey}
                  onSelectKey={setSelectedKey}
                  onAnswered={handleAnswered}
                />
              </div>

              {/* Rationale + actions */}
              {isRevealed && lastResult && (
                <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 animate-in slide-in-from-bottom-3">
                  <div className={`flex items-center gap-2 mb-3 text-sm font-semibold ${
                    lastResult.correct ? "text-green-400" : "text-red-400"
                  }`}>
                    {lastResult.correct
                      ? <><CheckCircle2 className="w-4 h-4" /> Correct!</>
                      : <><XCircle className="w-4 h-4" /> Incorrect</>
                    }
                  </div>
                  {!lastResult.correct && lastResult.correctSummary && (
                    <p className="text-green-300 text-sm bg-green-500/10 rounded-lg px-3 py-2 mb-3">
                      Correct answer: {lastResult.correctSummary}
                    </p>
                  )}
                  <h3 className="text-white font-semibold mb-2">Rationale</h3>
                  <p className="text-[#8A9BB0] text-sm leading-relaxed mb-5">
                    {questionData.rationale}
                  </p>

                  <button
                    onClick={handleShowBreakdown}
                    className="inline-flex items-center gap-1.5 mb-5 px-4 py-2 rounded-full border border-[#D1A84B]/40 bg-[#D1A84B]/10 text-[#D1A84B] hover:bg-[#D1A84B]/20 text-sm font-medium transition-colors"
                  >
                    <Lightbulb className="w-4 h-4" />
                    {breakdownOpen && breakdownForId === questionData.id ? "Hide Breakdown" : "Breakdown"}
                    {breakdownOpen && breakdownForId === questionData.id
                      ? <ChevronUp className="w-3.5 h-3.5" />
                      : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  {breakdownOpen && breakdownForId === questionData.id && (
                    <div className="mb-5 bg-[#070B14] border border-[#1B2331] rounded-xl p-4 space-y-3">
                      {breakdownLoading ? (
                        <div className="flex items-center gap-2 text-[#8A9BB0] text-sm py-4 justify-center">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Walking through the clinical judgment model…
                        </div>
                      ) : breakdownError ? (
                        <p className="text-red-400 text-sm">{breakdownError}</p>
                      ) : breakdownData ? (
                        <>
                          <div>
                            <h4 className="text-[#D1A84B] text-xs font-semibold uppercase tracking-wide mb-1">What this question is really asking</h4>
                            <p className="text-white text-sm leading-relaxed">{breakdownData.specificPrompt}</p>
                          </div>
                          <div className="space-y-2.5 pt-2 border-t border-[#1B2331]">
                            <h4 className="text-[#D1A84B] text-xs font-semibold uppercase tracking-wide">Clinical Judgment Walkthrough</h4>
                            {breakdownData.skills.map((s, i) => (
                              <div key={i} className="flex gap-2.5">
                                <span className="shrink-0 w-5 h-5 rounded-full bg-purple-600/20 text-purple-300 text-[10px] font-bold flex items-center justify-center mt-0.5">
                                  {i + 1}
                                </span>
                                <div>
                                  <div className="text-white text-xs font-semibold">{s.skill}</div>
                                  <p className="text-[#8A9BB0] text-xs leading-relaxed mt-0.5">{s.explanation}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : null}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Rating */}
                    <div className="flex items-center gap-2">
                      <span className="text-[#8A9BB0] text-xs">Rate this question:</span>
                      <button
                        onClick={() => handleRate("up")}
                        className={`p-1.5 rounded-lg transition-colors ${
                          rated === "up" ? "bg-green-500/20 text-green-400" : "text-[#8A9BB0] hover:text-green-400"
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleRate("down")}
                        className={`p-1.5 rounded-lg transition-colors ${
                          rated === "down" ? "bg-red-500/20 text-red-400" : "text-[#8A9BB0] hover:text-red-400"
                        }`}
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => {
                          const el = document.querySelector("#maia-bubble-btn") as HTMLButtonElement | null;
                          if (el) el.click();
                          else toast.info("Open the MAIA chat bubble to ask for a deeper explanation.");
                        }}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-purple-500/40 bg-purple-600/10 text-purple-300 hover:bg-purple-600/20 text-sm font-medium transition-colors"
                      >
                        <MessageSquare className="w-4 h-4" />
                        Explain with MAIA
                      </button>
                      <button
                        onClick={handleNext}
                        className="flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-2.5 rounded-full font-medium text-sm transition-colors"
                      >
                        Next <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : authLoading || isQuestionLoading || isFetching ? (
            <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col items-center justify-center min-h-[400px]">
              <Activity className="w-10 h-10 text-[#D1A84B] animate-pulse mb-4" />
              <p className="text-[#8A9BB0]">{authLoading ? "Preparing your secure session..." : "Loading question..."}</p>
            </div>
          ) : questionError ? (
            <div className="bg-[#0D1422] border border-red-500/20 rounded-2xl p-8 flex flex-col items-center justify-center min-h-[400px] text-center">
              <AlertCircle className="w-10 h-10 text-red-400 mb-4" />
              <h3 className="text-white text-lg font-semibold mb-2">We couldn't load a question</h3>
              <p className="text-[#8A9BB0] text-sm max-w-sm">{questionErrorMessage}</p>
              <button
                onClick={() => fetchNext()}
                className="mt-5 inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-2.5 rounded-full font-medium text-sm transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Retry
              </button>
            </div>
          ) : isNoMatch ? (
            <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-10 flex flex-col items-center justify-center text-center min-h-[400px]">
              <Trophy className="w-12 h-12 text-[#8A9BB0] mb-4" />
              <h3 className="text-white text-xl font-bold mb-2">No questions match this filter</h3>
              <p className="text-[#8A9BB0] text-sm mb-6 max-w-xs">
                There are no questions in the bank for this combination of category and type. Try selecting a
                different category or type.
              </p>
            </div>
          ) : isExhausted ? (
            <div className="bg-[#0D1422] border border-[#D1A84B]/30 rounded-2xl p-10 flex flex-col items-center justify-center text-center min-h-[400px]">
              <Trophy className="w-12 h-12 text-[#D1A84B] mb-4" />
              <h3 className="text-white text-xl font-bold mb-2">
                You've seen all {bankStats?.total ?? ""} questions!
              </h3>
              <p className="text-[#8A9BB0] text-sm mb-6 max-w-xs">
                Impressive work. Reset to go again with a fresh bank — your progress stats are saved.
              </p>
              <button
                onClick={handleStartOver}
                className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-3 rounded-full font-semibold transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Start Over
              </button>
            </div>
          ) : (
            <div className="bg-[#0D1422] border border-red-500/20 rounded-2xl p-8 text-center text-[#8A9BB0]">
              <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-4" />
              <p>The question bank returned an unexpected response. Please retry.</p>
              <button onClick={() => fetchNext()} className="mt-4 block mx-auto text-[#D1A84B] underline text-sm">
                Retry
              </button>
            </div>
          )}
        </div>

        {/* RIGHT: Progress panel */}
        <div className="space-y-4">
          {/* Tab switcher */}
          <div className="flex bg-[#0D1422] border border-[#1B2331] rounded-xl p-1">
            <button
              onClick={() => setActiveTab("session")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === "session"
                  ? "bg-[#1B2331] text-white"
                  : "text-[#8A9BB0] hover:text-white"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              This Session
            </button>
            <button
              onClick={() => setActiveTab("alltime")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === "alltime"
                  ? "bg-[#1B2331] text-white"
                  : "text-[#8A9BB0] hover:text-white"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              All Time
            </button>
          </div>

          {/* Stats card */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
            <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
              <Target className="w-4 h-4 text-[#D1A84B]" />
              {activeTab === "session" ? "Session Progress" : "All-Time Progress"}
            </h3>

            {activeTab === "session" ? (
              <>
                <div className="grid grid-cols-3 gap-3 mb-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-400">{sessionCorrect}</div>
                    <div className="text-[#8A9BB0] text-xs mt-0.5">Correct</div>
                  </div>
                  <div className="text-center border-x border-[#1B2331]">
                    <div className="text-2xl font-bold text-red-400">{sessionAnswered - sessionCorrect}</div>
                    <div className="text-[#8A9BB0] text-xs mt-0.5">Wrong</div>
                  </div>
                  <div className="text-center">
                    <div className={`text-2xl font-bold ${accuracyColor(sessionAccuracy)}`}>{sessionAccuracy}%</div>
                    <div className="text-[#8A9BB0] text-xs mt-0.5">Accuracy</div>
                  </div>
                </div>

                {sessionAnswered > 0 && (
                  <div className="mb-4">
                    <div className="h-2 bg-[#1B2331] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${accuracyBarColor(sessionAccuracy)}`}
                        style={{ width: `${sessionAccuracy}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Streak */}
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="flex items-center gap-1.5 text-sm">
                    <Flame className={`w-4 h-4 ${currentStreak > 0 ? "text-orange-400" : "text-[#8A9BB0]/40"}`} />
                    <span className="text-[#8A9BB0] text-xs">Streak</span>
                    <span className={`font-bold ${currentStreak > 0 ? "text-orange-400" : "text-[#8A9BB0]/40"}`}>
                      {currentStreak}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-sm">
                    <Trophy className="w-4 h-4 text-[#D1A84B]/60" />
                    <span className="text-[#8A9BB0] text-xs">Best</span>
                    <span className="font-bold text-[#D1A84B]/80">{persistentStats.bestStreak}</span>
                  </div>
                </div>

                {sessionAnswered >= 10 && sessionAccuracy >= 70 && (
                  <div className="flex items-center gap-2 text-[#D1A84B] text-xs bg-[#D1A84B]/10 rounded-lg px-3 py-2 mb-3">
                    <Trophy className="w-3 h-3" />
                    Great accuracy! Keep it up.
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3 mb-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-white">{persistentStats.totalAnswered}</div>
                    <div className="text-[#8A9BB0] text-xs mt-0.5">Answered</div>
                  </div>
                  <div className="text-center border-x border-[#1B2331]">
                    <div className={`text-2xl font-bold ${accuracyColor(allTimeAccuracy)}`}>{allTimeAccuracy}%</div>
                    <div className="text-[#8A9BB0] text-xs mt-0.5">Accuracy</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-orange-400">{persistentStats.bestStreak}</div>
                    <div className="text-[#8A9BB0] text-xs mt-0.5">Best Streak</div>
                  </div>
                </div>

                {persistentStats.totalAnswered > 0 && (
                  <div className="mb-4">
                    <div className="h-2 bg-[#1B2331] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${accuracyBarColor(allTimeAccuracy)}`}
                        style={{ width: `${allTimeAccuracy}%` }}
                      />
                    </div>
                    <div className="flex justify-between mt-1">
                      <span className="text-[#8A9BB0] text-[10px]">{persistentStats.totalCorrect} correct</span>
                      <span className="text-[#8A9BB0] text-[10px]">{persistentStats.totalAnswered - persistentStats.totalCorrect} wrong</span>
                    </div>
                  </div>
                )}

                {/* Category breakdown */}
                {categoryBreakdown.length > 0 && (
                  <div>
                    <h4 className="text-[#8A9BB0] text-xs font-semibold uppercase tracking-wide mb-2">By Category</h4>
                    <div className="space-y-2">
                      {categoryBreakdown.map(cat => (
                        <div key={cat.label}>
                          <div className="flex justify-between items-center mb-0.5">
                            <span className="text-white text-xs">{cat.label}</span>
                            <span className={`text-xs font-semibold ${accuracyColor(cat.accuracy)}`}>
                              {cat.accuracy}% <span className="text-[#8A9BB0] font-normal">({cat.total})</span>
                            </span>
                          </div>
                          <div className="h-1.5 bg-[#1B2331] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${accuracyBarColor(cat.accuracy)}`}
                              style={{ width: `${cat.accuracy}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {persistentStats.totalAnswered === 0 && (
                  <p className="text-[#8A9BB0] text-xs text-center py-2">Answer questions to build your progress history.</p>
                )}
              </>
            )}

            <div className="flex gap-2 mt-4">
              <button
                onClick={handleResetSession}
                className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 text-xs transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Session
              </button>
              {activeTab === "alltime" && persistentStats.totalAnswered > 0 && (
                <button
                  onClick={handleResetAllTime}
                  className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg border border-red-500/20 text-red-400/60 hover:text-red-400 hover:border-red-500/40 text-xs transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear All
                </button>
              )}
            </div>
          </div>

          {/* Question history */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5" ref={historyRef}>
            <h3 className="text-white font-semibold mb-3 text-sm">
              Previous Questions
              {history.length > 0 && (
                <span className="ml-2 text-[#8A9BB0] font-normal">({history.length})</span>
              )}
            </h3>

            {history.length === 0 ? (
              <p className="text-[#8A9BB0] text-xs">Answer a question to see your history.</p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 scrollbar-thin">
                {history.map((item, idx) => (
                  <div key={`${item.id}-${idx}`} className="border border-[#1B2331] rounded-xl overflow-hidden">
                    <button
                      onClick={() => setExpandedHistory(expandedHistory === item.id + idx ? null : item.id + idx)}
                      className="w-full flex items-start gap-2.5 p-3 text-left hover:bg-[#1B2331]/40 transition-colors"
                    >
                      <span className={`mt-0.5 shrink-0 ${item.correct ? "text-green-400" : "text-red-400"}`}>
                        {item.correct ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      </span>
                      <span className="text-[#8A9BB0] text-xs leading-snug line-clamp-2 flex-1">{item.stem}</span>
                      {expandedHistory === item.id + idx
                        ? <ChevronUp className="w-3.5 h-3.5 text-[#8A9BB0] shrink-0 mt-0.5" />
                        : <ChevronDown className="w-3.5 h-3.5 text-[#8A9BB0] shrink-0 mt-0.5" />
                      }
                    </button>
                    {expandedHistory === item.id + idx && (
                      <div className="px-3 pb-3 space-y-2">
                        {/* Category + difficulty + type badges */}
                        <div className="flex gap-2 mb-1 flex-wrap">
                          <span className="px-2 py-0.5 bg-[#1B2331] rounded-full text-[#8A9BB0] text-xs capitalize">{item.category}</span>
                          <span className={`px-2 py-0.5 rounded-full text-xs capitalize ${
                            item.difficulty === "easy" ? "text-green-400 bg-green-400/10"
                            : item.difficulty === "hard" ? "text-red-400 bg-red-400/10"
                            : "text-yellow-400 bg-yellow-400/10"
                          }`}>{item.difficulty}</span>
                          <span className="px-2 py-0.5 rounded-full text-xs bg-purple-600/10 text-purple-300">
                            {QUESTION_TYPE_LABELS[item.type]}
                          </span>
                        </div>
                        {/* Selected answer summary — always shown; green if correct, red if wrong */}
                        <div className={`flex items-start gap-2 text-xs rounded-lg px-2.5 py-2 ${
                          item.correct ? "text-green-300 bg-green-500/10" : "text-red-300 bg-red-500/10"
                        }`}>
                          {item.correct
                            ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-green-400" />
                            : <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
                          }
                          <span>{item.answerSummary}</span>
                        </div>
                        {/* Correct answer — only shown when user was wrong */}
                        {!item.correct && item.correctSummary && (
                          <div className="flex items-start gap-2 text-xs text-green-300 bg-green-500/10 rounded-lg px-2.5 py-2">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-green-400" />
                            <span>{item.correctSummary}</span>
                          </div>
                        )}
                        {/* Rationale */}
                        {item.rationale && (
                          <p className="text-[#8A9BB0] text-xs leading-relaxed pt-1.5 border-t border-[#1B2331]">
                            {item.rationale}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter-change confirmation dialog — shown when a multi-step question is in progress */}
      {pendingFilterChange && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-yellow-500/10 border border-yellow-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Target className="w-4 h-4 text-yellow-400" />
              </div>
              <div>
                <p className="text-white font-semibold text-sm mb-1">Discard your progress?</p>
                <p className="text-[#8A9BB0] text-sm leading-relaxed">
                  You're in the middle of answering this question. Changing filters will load a new question and any work you've done will be lost.
                </p>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button
                onClick={cancelFilterChange}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 text-sm font-medium transition-colors"
              >
                Keep going
              </button>
              <button
                onClick={confirmFilterChange}
                className="flex-1 px-4 py-2.5 rounded-xl bg-yellow-500/10 border border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/20 text-sm font-semibold transition-colors"
              >
                Discard &amp; apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

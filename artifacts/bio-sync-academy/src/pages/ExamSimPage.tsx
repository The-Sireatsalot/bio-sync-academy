import PageMeta from "../components/PageMeta";
import { useState, useRef, useEffect, useCallback } from "react";
import QuestionErrorBoundary from "../components/nclex/QuestionErrorBoundary";
import { useNavigate } from "react-router-dom";
import {
  Clock, X, ShieldAlert, CheckCircle2, XCircle, ArrowRight,
  Trophy, AlertTriangle, ListFilter, Loader2, BookOpen, Infinity,
} from "lucide-react";
import { api } from "../lib/api";
import QuestionRenderer from "../components/nclex/QuestionRenderer";
import { CATEGORY_LABELS, CATEGORY_SLUGS } from "../lib/nclexCategories";
import { NGN_QUESTION_TYPES, QUESTION_TYPE_LABELS } from "../types/nclexQuestion";
import type { NclexQuestion, NgnQuestionType, QuestionAnswerResult, ExamResult } from "../types/nclexQuestion";

type Phase = "setup" | "active" | "finished";
type Mode = "simulation" | "endless";

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function ExamSimPage() {
  const navigate = useNavigate();

  const [phase, setPhase] = useState<Phase>("setup");
  const [mode, setMode] = useState<Mode>("simulation");
  const [categories, setCategories] = useState<string[]>([...CATEGORY_SLUGS]);
  const [types, setTypes] = useState<string[]>([...NGN_QUESTION_TYPES]);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isEndless, setIsEndless] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [question, setQuestion] = useState<NclexQuestion | null>(null);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [maxQuestions, setMaxQuestions] = useState(75);
  const [timeLimitMs, setTimeLimitMs] = useState(90 * 60 * 1000);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<QuestionAnswerResult | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [advancing, setAdvancing] = useState(false);

  const [result, setResult] = useState<ExamResult | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [nextError, setNextError] = useState<string | null>(null);
  const pendingLeaveRef = useRef(false);
  const autoFinishTriggeredRef = useRef(false);

  const questionCardRef = useRef<HTMLDivElement>(null);

  // Live timer while an exam is active.
  useEffect(() => {
    if (phase !== "active") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const elapsedMs = startedAt ? now - startedAt : 0;
  const remainingMs = timeLimitMs - elapsedMs;

  // Warn on tab close / hard refresh mid-exam.
  useEffect(() => {
    if (phase !== "active") return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [phase]);

  // Intercept the browser back button mid-exam with the same confirmation
  // used for the in-page exit control, rather than silently navigating away.
  useEffect(() => {
    if (phase !== "active") return;
    window.history.pushState(null, "", window.location.href);
    const handlePopState = () => {
      if (pendingLeaveRef.current) return;
      window.history.pushState(null, "", window.location.href);
      setShowExitConfirm(true);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [phase]);

  const toggleCategory = (slug: string) => {
    setCategories((prev) => (prev.includes(slug) ? prev.filter((c) => c !== slug) : [...prev, slug]));
  };

  const toggleType = (type: string) => {
    setTypes((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));
  };

  const handleStart = async () => {
    if (categories.length === 0 || types.length === 0) {
      setStartError("Select at least one category and one question type.");
      return;
    }
    setStarting(true);
    setStartError(null);
    try {
      const res = await api.nclex.examStart({ categories, types, endless: mode === "endless" });
      setSessionId(res.sessionId);
      setIsEndless(res.endless === true);
      setCorrectCount(0);
      setQuestion({ ...res.question, type: (res.question as any).type || "multiple-choice" });
      setQuestionNumber(res.questionNumber);
      setMaxQuestions(res.maxQuestions);
      setTimeLimitMs(res.timeLimitMs);
      setStartedAt(Date.now());
      setNow(Date.now());
      setSelectedKey(null);
      setLastResult(null);
      setIsRevealed(false);
      setResult(null);
      setNextError(null);
      autoFinishTriggeredRef.current = false;
      setPhase("active");
    } catch (err: any) {
      setStartError(err?.message || "Failed to start the exam simulation. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  const handleAnswered = (r: QuestionAnswerResult) => {
    if (isRevealed) return;
    setIsRevealed(true);
    setLastResult(r);
    if (r.correct) setCorrectCount((n) => n + 1);
  };

  const handleNext = useCallback(async () => {
    if (!sessionId || !lastResult || advancing) return;
    setAdvancing(true);
    setNextError(null);
    try {
      const res = await api.nclex.examAnswer(sessionId, { correct: lastResult.correct, questionId: question?.id ?? "" });
      if (res.finished) {
        setResult(res.result);
        setPhase("finished");
      } else {
        setQuestion({ ...res.question, type: (res.question as any).type || "multiple-choice" });
        setQuestionNumber(res.questionNumber);
        setSelectedKey(null);
        setLastResult(null);
        setIsRevealed(false);
        questionCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch {
      setNextError("Connection error — please try again.");
    } finally {
      setAdvancing(false);
    }
  }, [sessionId, lastResult, advancing, question]);

  const handleSkip = useCallback(async () => {
    if (!sessionId || advancing) return;
    setAdvancing(true);
    setNextError(null);
    try {
      const res = await api.nclex.examAnswer(sessionId, { correct: false, questionId: question?.id ?? "" });
      if (res.finished) {
        setResult(res.result);
        setPhase("finished");
      } else {
        setQuestion({ ...res.question, type: (res.question as any).type || "multiple-choice" });
        setQuestionNumber(res.questionNumber);
        setSelectedKey(null);
        setLastResult(null);
        setIsRevealed(false);
        questionCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch {
      setNextError("Connection error — please try again.");
    } finally {
      setAdvancing(false);
    }
  }, [sessionId, advancing, question]);

  // Auto-finish when the timer hits zero in simulation mode.
  useEffect(() => {
    if (phase !== "active" || isEndless || remainingMs > 0) return;
    if (autoFinishTriggeredRef.current) return;
    autoFinishTriggeredRef.current = true;
    // Disable all answer controls immediately so no further input is accepted.
    setIsRevealed(true);
    const sid = sessionId;
    const qid = question?.id ?? "";
    const wasCorrect = lastResult?.correct ?? false;
    if (!sid) { setPhase("finished"); return; }
    setAdvancing(true);
    api.nclex.examAnswer(sid, { correct: wasCorrect, questionId: qid })
      .then((res) => {
        if (res.finished) setResult(res.result);
        setPhase("finished");
      })
      .catch(() => setPhase("finished"))
      .finally(() => setAdvancing(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingMs, phase, isEndless]);

  const confirmExit = () => {
    pendingLeaveRef.current = true;
    navigate("/nclex");
  };

  const requestExit = () => setShowExitConfirm(true);

  return (
    <div className="fixed inset-0 z-50 bg-[#070B14] text-white overflow-y-auto">
      <PageMeta
        title="NCLEX Exam Simulation — Bio-Sync Academy"
        description="Practice adaptive NCLEX exam simulation with timed, question-by-question format."
        path="/nclex/exam"
        noIndex={true}
      />
      {phase === "setup" && (
        <div className="min-h-full flex items-center justify-center p-6">
          <div className="w-full max-w-2xl bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8">
            {/* Mode toggle */}
            <div className="flex items-center bg-[#070B14] border border-[#1B2331] rounded-xl p-1 mb-6">
              <button
                onClick={() => setMode("simulation")}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  mode === "simulation"
                    ? "bg-[#D1A84B] text-[#070B14]"
                    : "text-[#8A9BB0] hover:text-white"
                }`}
              >
                <ShieldAlert className="w-4 h-4" />
                Full Simulation
              </button>
              <button
                onClick={() => setMode("endless")}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  mode === "endless"
                    ? "bg-purple-600 text-white"
                    : "text-[#8A9BB0] hover:text-white"
                }`}
              >
                <Infinity className="w-4 h-4" />
                Endless Practice
              </button>
            </div>

            <div className="flex items-center gap-3 mb-2">
              {mode === "endless" ? (
                <BookOpen className="w-6 h-6 text-purple-400" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-[#D1A84B]" />
              )}
              <h1 className="text-2xl font-bold">
                {mode === "endless" ? "Endless Practice" : "Full Exam Simulation"}
              </h1>
            </div>
            <p className="text-sm text-[#8A9BB0] mb-6">
              {mode === "endless"
                ? "Practice as many questions as you like with no timer or auto-stop. Session ends only when the pool runs out or you exit."
                : "A timed, adaptive practice simulation — not an official NCLEX psychometric tool or licensed scoring engine. Once you begin, you cannot revisit or change an answered question."}
            </p>

            <div className="space-y-5 mb-6">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#8A9BB0] mb-2">
                  <ListFilter className="w-4 h-4" /> Categories
                </div>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_LABELS.map((label, i) => {
                    const slug = CATEGORY_SLUGS[i];
                    const active = categories.includes(slug);
                    return (
                      <button
                        key={slug}
                        onClick={() => toggleCategory(slug)}
                        className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                          active
                            ? "bg-[#D1A84B]/15 border-[#D1A84B] text-[#D1A84B]"
                            : "bg-transparent border-[#1B2331] text-[#8A9BB0]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-sm font-semibold text-[#8A9BB0] mb-2">Question Types</div>
                <div className="flex flex-wrap gap-2">
                  {NGN_QUESTION_TYPES.map((type) => {
                    const active = types.includes(type);
                    return (
                      <button
                        key={type}
                        onClick={() => toggleType(type)}
                        className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                          active
                            ? "bg-purple-600/15 border-purple-500 text-purple-300"
                            : "bg-transparent border-[#1B2331] text-[#8A9BB0]"
                        }`}
                      >
                        {QUESTION_TYPE_LABELS[type as NgnQuestionType]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-6 text-center">
              <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                <div className="text-lg font-bold">{mode === "endless" ? "No limit" : "90 min"}</div>
                <div className="text-xs text-[#8A9BB0]">Time cap</div>
              </div>
              <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                <div className="text-lg font-bold">{mode === "endless" ? "∞" : "15–75"}</div>
                <div className="text-xs text-[#8A9BB0]">Questions</div>
              </div>
              <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                <div className="text-lg font-bold">Adaptive</div>
                <div className="text-xs text-[#8A9BB0]">Difficulty</div>
              </div>
            </div>

            {startError && (
              <div className="mb-4 text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                {startError}
              </div>
            )}

            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate("/nclex")}
                className="px-4 py-3 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleStart}
                disabled={starting}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold transition-colors disabled:opacity-60 ${
                  mode === "endless"
                    ? "bg-purple-600 hover:bg-purple-500 text-white"
                    : "bg-[#D1A84B] hover:bg-[#B8912F] text-[#070B14]"
                }`}
              >
                {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {mode === "endless" ? "Start Endless Practice" : "Begin Exam Simulation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "active" && question && (
        <div className="min-h-full flex flex-col">
          <div className="sticky top-0 z-10 bg-[#070B14]/95 backdrop-blur border-b border-[#1B2331]">
            <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
              <div>
                <div className={`text-xs uppercase tracking-wide font-semibold ${isEndless ? "text-purple-400" : "text-[#D1A84B]"}`}>
                  {isEndless ? "Endless Practice" : "Practice Simulation"}
                </div>
                <div className="text-sm text-[#8A9BB0]">
                  {isEndless ? `Question ${questionNumber}` : `Question ${questionNumber} of up to ${maxQuestions}`}
                </div>
              </div>
              {isEndless ? (
                <div className="flex items-center gap-1.5 text-sm font-mono text-white">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  {correctCount} / {questionNumber - (isRevealed ? 0 : 1)} correct
                </div>
              ) : (
                <div className={`flex items-center gap-1.5 text-sm font-mono ${remainingMs < 5 * 60 * 1000 ? "text-red-400" : "text-white"}`}>
                  <Clock className="w-4 h-4" />
                  {formatClock(remainingMs)}
                </div>
              )}
              <button
                onClick={requestExit}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-red-500/50 transition-colors text-sm"
              >
                <X className="w-4 h-4" /> Exit
              </button>
            </div>
          </div>

          <div className="flex-1 max-w-3xl mx-auto w-full px-4 py-8">
            <div ref={questionCardRef} className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 md:p-8">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-xs px-2 py-1 rounded-full bg-[#1B2331] text-[#8A9BB0] capitalize">
                  {question.category}
                </span>
                <span className="text-xs px-2 py-1 rounded-full bg-[#1B2331] text-[#8A9BB0] capitalize">
                  {question.difficulty || "medium"}
                </span>
              </div>
              <p className="text-base md:text-lg leading-relaxed mb-6">{question.stem}</p>

              <QuestionErrorBoundary
                resetKey={question.id}
                onSkip={handleSkip}
                skipping={advancing}
              >
                <QuestionRenderer
                  key={question.id}
                  question={question}
                  isRevealed={isRevealed}
                  selectedKey={selectedKey}
                  onSelectKey={setSelectedKey}
                  onAnswered={handleAnswered}
                />
              </QuestionErrorBoundary>

              {nextError && (
                <div className="mt-4 flex items-center gap-3 text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
                  <span className="flex-1">{nextError}</span>
                  <button onClick={() => setNextError(null)} className="shrink-0 text-red-400 hover:text-red-300 font-semibold">
                    Dismiss
                  </button>
                </div>
              )}

              {isRevealed && lastResult && (
                <div className="mt-6 pt-6 border-t border-[#1B2331]">
                  <div className={`flex items-center gap-2 font-semibold mb-2 ${lastResult.correct ? "text-green-400" : "text-red-400"}`}>
                    {lastResult.correct ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                    {lastResult.correct ? "Correct" : "Incorrect"}
                  </div>
                  {!lastResult.correct && lastResult.correctSummary && (
                    <p className="text-sm text-[#8A9BB0] mb-2">Correct answer: {lastResult.correctSummary}</p>
                  )}
                  {question.rationale && (
                    <p className="text-sm text-[#8A9BB0] leading-relaxed">{question.rationale}</p>
                  )}
                  <button
                    onClick={handleNext}
                    disabled={advancing}
                    className="mt-5 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#D1A84B] hover:bg-[#B8912F] text-[#070B14] font-semibold transition-colors disabled:opacity-60"
                  >
                    {advancing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    Next Question
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {phase === "finished" && result && (
        <div className="min-h-full flex items-center justify-center p-6">
          <div className="w-full max-w-2xl bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8">
            {isEndless ? (
              <>
                <div className="flex items-center gap-3 mb-2">
                  <BookOpen className="w-7 h-7 text-purple-400" />
                  <h1 className="text-2xl font-bold">Practice Complete</h1>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 text-center">
                  <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                    <div className="text-lg font-bold">{result.questionsAnswered}</div>
                    <div className="text-xs text-[#8A9BB0]">Questions</div>
                  </div>
                  <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                    <div className="text-lg font-bold">{result.correctCount}</div>
                    <div className="text-xs text-[#8A9BB0]">Correct</div>
                  </div>
                  <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                    <div className="text-lg font-bold">
                      {result.questionsAnswered > 0 ? Math.round((result.correctCount / result.questionsAnswered) * 100) : 0}%
                    </div>
                    <div className="text-xs text-[#8A9BB0]">Accuracy</div>
                  </div>
                  <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                    <div className="text-lg font-bold">{formatClock(result.timeUsedMs)}</div>
                    <div className="text-xs text-[#8A9BB0]">Time spent</div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3 mb-2">
                  <Trophy className={`w-7 h-7 ${result.passed ? "text-[#D1A84B]" : "text-[#8A9BB0]"}`} />
                  <h1 className="text-2xl font-bold">
                    {result.passed ? "Likely Pass" : "Likely Not Yet Passing"}
                  </h1>
                </div>
                <div className="flex items-start gap-2 text-xs text-[#8A9BB0] bg-[#070B14] border border-[#1B2331] rounded-lg p-3 mb-6">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  This is a simplified practice simulation estimate, not an official NCSBN
                  scoring result or a guarantee of your real exam outcome.
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 text-center">
                  <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                    <div className="text-lg font-bold">{Math.round(result.confidence * 100)}%</div>
                    <div className="text-xs text-[#8A9BB0]">Confidence</div>
                  </div>
                  <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                    <div className="text-lg font-bold">{result.questionsAnswered}</div>
                    <div className="text-xs text-[#8A9BB0]">Questions</div>
                  </div>
                  <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                    <div className="text-lg font-bold">{result.correctCount}</div>
                    <div className="text-xs text-[#8A9BB0]">Correct</div>
                  </div>
                  <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-3">
                    <div className="text-lg font-bold">{formatClock(result.timeUsedMs)}</div>
                    <div className="text-xs text-[#8A9BB0]">Time used</div>
                  </div>
                </div>
              </>
            )}

            <div className="mb-6">
              <div className="text-sm font-semibold text-[#8A9BB0] mb-2">Category Breakdown</div>
              <div className="space-y-2">
                {result.categoryBreakdown.map((c) => (
                  <div key={c.category} className="flex items-center justify-between bg-[#070B14] border border-[#1B2331] rounded-lg px-3 py-2">
                    <span className="text-sm capitalize">{c.category}</span>
                    <span className="text-sm text-[#8A9BB0]">
                      {c.correct}/{c.total} ({c.accuracy}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setPhase("setup")}
                className="flex-1 px-4 py-3 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-white transition-colors"
              >
                Retake
              </button>
              <button
                onClick={() => navigate("/nclex")}
                className="flex-1 px-4 py-3 rounded-xl bg-[#D1A84B] hover:bg-[#B8912F] text-[#070B14] font-semibold transition-colors"
              >
                Back to NCLEX Practice
              </button>
            </div>
          </div>
        </div>
      )}

      {showExitConfirm && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
            <h2 className="text-lg font-bold mb-2">
              {isEndless ? "End this practice session?" : "Leave the exam simulation?"}
            </h2>
            <p className="text-sm text-[#8A9BB0] mb-6">
              {isEndless
                ? "Your progress in this endless practice session will be lost and cannot be resumed."
                : "Your progress in this timed simulation will be lost and cannot be resumed."}
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-white transition-colors"
              >
                Stay
              </button>
              <button
                onClick={confirmExit}
                className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold transition-colors"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

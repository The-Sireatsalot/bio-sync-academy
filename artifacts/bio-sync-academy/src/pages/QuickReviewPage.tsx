import PageMeta from "../components/PageMeta";
import { useState, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import {
  CheckCircle2, X, ArrowLeftRight, ChevronRight, ChevronLeft,
  Trophy, Zap, Loader2, Lock,
} from "lucide-react";

const INTERACTIVE_TYPES = new Set([
  "quiz", "checkpoint", "true_false", "fill_blank", "challenge", "case_study", "flashcard",
]);

interface Step {
  id: string; type: string; title: string;
  content?: string | null; question?: string | null;
  options?: string[] | null; correct?: number | null;
  explanation?: string | null; metadata?: Record<string, any> | null;
}
interface Module { id: string; title: string; steps: Step[]; }
interface Pathway { id: string; title: string; modules: Module[]; }
type StoneResult = "correct" | "wrong" | "skipped";

export default function QuickReviewPage() {
  const { id } = useParams<{ id: string }>();
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<Map<string, StoneResult>>(new Map());
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [fillInput, setFillInput] = useState("");
  const [fillCorrect, setFillCorrect] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);

  const { data, isLoading, isError } = useQuery<Pathway>({
    queryKey: ["pathway", id],
    queryFn: () => api.pathways.get(id!),
    enabled: !!id,
    staleTime: 30_000,
  });

  const stones = useMemo(() => {
    if (!data?.modules) return [] as Step[];
    return data.modules.flatMap(m => m.steps).filter(s => INTERACTIVE_TYPES.has(s.type));
  }, [data]);

  const current = stones[idx];
  const totalStones = stones.length;

  const resetStone = () => {
    setIsCardFlipped(false); setSelectedAnswer(null); setIsAnswered(false);
    setFillInput(""); setFillCorrect(null);
  };

  const advance = (result: StoneResult) => {
    setResults(r => new Map(r).set(current.id, result));
    if (idx + 1 >= totalStones) { setDone(true); }
    else { setIdx(i => i + 1); resetStone(); }
  };

  const handleMCQ = (oi: number) => {
    if (isAnswered) return;
    setSelectedAnswer(oi);
    setIsAnswered(true);
  };

  const handleFillCheck = () => {
    const expected = (current.metadata?.answer as string ?? "").toLowerCase().trim();
    const actual = fillInput.toLowerCase().trim();
    const correct = actual === expected
      || (actual.length >= 3 && expected.includes(actual))
      || (expected.length >= 3 && actual.includes(expected));
    setFillCorrect(correct);
    setIsAnswered(true);
  };

  if (isLoading) return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <Loader2 className="w-8 h-8 text-[#D1A84B] animate-spin" />
    </div>
  );

  if (isError || !data) return (
    <div className="max-w-md mx-auto px-4 py-20 text-center">
      <Lock className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-40" />
      <h2 className="text-white font-bold text-xl mb-2">Pathway not found</h2>
      <Link to="/pathways" className="text-[#D1A84B] hover:underline text-sm">← Back to Pathways</Link>
    </div>
  );

  if (stones.length === 0) return (
    <div className="max-w-md mx-auto px-4 py-20 text-center">
      <Zap className="w-10 h-10 text-[#D1A84B] mx-auto mb-4 opacity-60" />
      <h2 className="text-white font-bold text-xl mb-2">No interactive stones yet</h2>
      <p className="text-[#8A9BB0] mb-6">This pathway doesn't have quizzes, flashcards, or practice stones to review.</p>
      <Link to={`/pathways/${id}`} className="text-[#D1A84B] hover:underline text-sm">← Back to Pathway</Link>
    </div>
  );

  // ── Summary screen ─────────────────────────────────────────────────────────
  if (done) {
    let correct = 0, wrong = 0, skipped = 0;
    const byType: Record<string, { correct: number; total: number }> = {};
    for (const stone of stones) {
      const r = results.get(stone.id);
      if (!byType[stone.type]) byType[stone.type] = { correct: 0, total: 0 };
      byType[stone.type].total++;
      if (r === "correct") { correct++; byType[stone.type].correct++; }
      else if (r === "wrong") wrong++;
      else skipped++;
    }
    const pct = Math.round((correct / totalStones) * 100);

    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <PageMeta title={`Quick Review Results — ${data.title}`} description="" path={`/pathways/${id}/quick-review`} noIndex />
        <div className="text-center mb-10">
          <Trophy className={`w-14 h-14 mx-auto mb-4 ${pct >= 80 ? "text-[#D1A84B]" : pct >= 60 ? "text-blue-400" : "text-[#8A9BB0]"}`} />
          <h1 className="text-2xl font-bold text-white mb-1">Quick Review Complete!</h1>
          <p className="text-[#8A9BB0]">{correct}/{totalStones} correct — {pct}%</p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-8">
          {[{ label: "Correct", val: correct, cls: "border-green-500/20 bg-green-500/10 text-green-400" },
            { label: "Wrong",   val: wrong,   cls: "border-red-500/20 bg-red-500/10 text-red-400" },
            { label: "Skipped", val: skipped, cls: "border-[#1B2331] bg-[#1B2331] text-[#8A9BB0]" }].map(s => (
            <div key={s.label} className={`border rounded-xl p-4 text-center ${s.cls}`}>
              <p className="text-2xl font-bold">{s.val}</p>
              <p className="text-xs mt-1 opacity-70">{s.label}</p>
            </div>
          ))}
        </div>

        {Object.entries(byType).length > 1 && (
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-5 mb-8">
            <p className="text-[#8A9BB0] text-xs uppercase tracking-wider mb-3">By Stone Type</p>
            <div className="space-y-2.5">
              {Object.entries(byType).map(([type, s]) => (
                <div key={type} className="flex items-center gap-3">
                  <span className="text-[#8A9BB0] text-sm capitalize w-24 shrink-0">{type.replace("_", " ")}</span>
                  <div className="flex-1 h-1.5 bg-[#1B2331] rounded-full overflow-hidden">
                    <div className="h-full bg-[#D1A84B] rounded-full" style={{ width: s.total ? `${(s.correct / s.total) * 100}%` : "0%" }} />
                  </div>
                  <span className="text-white text-sm font-medium tabular-nums w-12 text-right">{s.correct}/{s.total}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={() => { setIdx(0); setResults(new Map()); setDone(false); resetStone(); }}
            className="flex-1 py-3 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 transition-colors text-sm font-medium"
          >
            Try Again
          </button>
          <Link
            to={`/pathways/${id}`}
            className="flex-1 py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium text-sm transition-colors flex items-center justify-center gap-2"
          >
            Back to Pathway <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  // ── Active review ──────────────────────────────────────────────────────────
  const pct = totalStones > 0 ? (idx / totalStones) * 100 : 0;
  const isFlashcard = current.type === "flashcard";
  const isMCQ = ["quiz", "checkpoint", "true_false", "challenge"].includes(current.type);
  const isFill = current.type === "fill_blank";
  const isCase = current.type === "case_study";
  const caseQ = isCase ? (current.metadata?.questions as any[])?.[0] : null;

  return (
    <div className="max-w-xl mx-auto px-4 py-8">
      <PageMeta title={`Quick Review — ${data.title}`} description="Practice interactive stones from this pathway." path={`/pathways/${id}/quick-review`} noIndex />

      <div className="flex items-center justify-between mb-4">
        <Link to={`/pathways/${id}`} className="flex items-center gap-1.5 text-[#8A9BB0] hover:text-white transition-colors text-sm">
          <ChevronLeft className="w-4 h-4" /> Exit
        </Link>
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-[#D1A84B]" />
          <span className="text-white text-sm font-semibold">Quick Review</span>
          <span className="text-[#8A9BB0] text-sm">{idx + 1}/{totalStones}</span>
        </div>
        <button onClick={() => advance("skipped")} className="text-[#8A9BB0] hover:text-white text-sm transition-colors">Skip</button>
      </div>

      <div className="h-1.5 bg-[#1B2331] rounded-full mb-6 overflow-hidden">
        <div className="h-full bg-[#D1A84B] rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>

      <div className="flex items-center gap-2 mb-4">
        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#D1A84B]/10 text-[#D1A84B] border border-[#D1A84B]/20 capitalize">
          {current.type.replace("_", " ")}
        </span>
        <span className="text-[#8A9BB0] text-sm truncate">{current.title}</span>
      </div>

      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-4">
        {/* Flashcard */}
        {isFlashcard && (
          <div
            className="min-h-[160px] flex flex-col items-center justify-center cursor-pointer"
            onClick={() => setIsCardFlipped(f => !f)}
            role="button" tabIndex={0}
          >
            {!isCardFlipped ? (
              <div className="text-center">
                <p className="text-[#8A9BB0] text-xs uppercase tracking-wider mb-3">Front</p>
                <p className="text-white text-xl font-semibold">{current.content ?? current.title}</p>
                <p className="text-purple-400 text-sm mt-4 flex items-center gap-1.5 justify-center">
                  <ArrowLeftRight className="w-3.5 h-3.5" /> Tap to flip
                </p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-[#8A9BB0] text-xs uppercase tracking-wider mb-3">Back</p>
                <p className="text-purple-300 text-lg">{current.metadata?.back as string}</p>
                <p className="text-[#8A9BB0] text-sm mt-4 flex items-center gap-1.5 justify-center">
                  <ArrowLeftRight className="w-3.5 h-3.5" /> Flip back
                </p>
              </div>
            )}
          </div>
        )}

        {/* MCQ */}
        {isMCQ && current.question && (
          <div>
            <p className="text-white leading-relaxed mb-5">{current.question}</p>
            <div className="space-y-2">
              {(current.options ?? ["True", "False"]).map((opt, oi) => {
                const isSelected = selectedAnswer === oi;
                const isCorrect = oi === current.correct;
                let cls = "bg-[#070B14] border-[#1B2331] text-[#8A9BB0] hover:border-[#D1A84B]/40 hover:text-white";
                if (isAnswered) {
                  if (isCorrect) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                  else if (isSelected) cls = "bg-red-500/10 border-red-500/40 text-red-300";
                  else cls = "bg-[#070B14] border-[#1B2331] text-[#4A5568]";
                }
                return (
                  <button key={oi} onClick={() => handleMCQ(oi)} disabled={isAnswered}
                    className={`w-full text-left p-3 rounded-xl border-2 transition-all flex items-center gap-3 text-sm ${cls}`}>
                    <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">{String.fromCharCode(65+oi)}</span>
                    {opt}
                    {isAnswered && isCorrect && <CheckCircle2 className="w-4 h-4 text-green-400 ml-auto shrink-0" />}
                  </button>
                );
              })}
            </div>
            {isAnswered && current.explanation && (
              <div className={`mt-4 p-3 rounded-xl text-sm ${selectedAnswer === current.correct ? "bg-green-500/10 text-green-300" : "bg-red-500/10 text-red-300"}`}>
                {current.explanation}
              </div>
            )}
          </div>
        )}

        {/* Fill in the blank */}
        {isFill && current.question && (
          <div>
            <p className="text-white leading-relaxed mb-5">{current.question}</p>
            {!isAnswered ? (
              <div className="flex gap-2">
                <input type="text" value={fillInput} onChange={e => setFillInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && fillInput.trim() && handleFillCheck()}
                  placeholder="Type your answer…" autoFocus
                  className="flex-1 bg-[#070B14] border-2 border-[#1B2331] rounded-xl px-4 py-2.5 text-white placeholder:text-[#4A5568] outline-none focus:border-[#D1A84B]/50"
                />
                <button onClick={handleFillCheck} disabled={!fillInput.trim()}
                  className="px-5 py-2.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 text-white font-medium transition-colors">
                  Check
                </button>
              </div>
            ) : (
              <div className={`p-3 rounded-xl text-sm font-medium flex items-center gap-2 ${fillCorrect ? "bg-green-500/10 text-green-300" : "bg-red-500/10 text-red-300"}`}>
                {fillCorrect
                  ? <><CheckCircle2 className="w-4 h-4 shrink-0" /> Correct!</>
                  : <><X className="w-4 h-4 shrink-0" /> Answer: <span className="text-white ml-1">{current.metadata?.answer as string}</span></>}
              </div>
            )}
          </div>
        )}

        {/* Case study — first question only */}
        {isCase && caseQ && (
          <div>
            {current.content && (
              <p className="text-[#C4CDD8] mb-4 p-3 bg-[#D1A84B]/5 border-l-4 border-[#D1A84B] rounded-r-xl text-sm">{current.content}</p>
            )}
            <p className="text-white mb-4 leading-relaxed">{caseQ.question}</p>
            <div className="space-y-2">
              {caseQ.options?.map((opt: string, oi: number) => {
                const isSelected = selectedAnswer === oi;
                const isCorrect = oi === caseQ.correct;
                let cls = "bg-[#070B14] border-[#1B2331] text-[#8A9BB0] hover:border-[#D1A84B]/40 hover:text-white";
                if (isAnswered) {
                  if (isCorrect) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                  else if (isSelected) cls = "bg-red-500/10 border-red-500/40 text-red-300";
                  else cls = "bg-[#070B14] border-[#1B2331] text-[#4A5568]";
                }
                return (
                  <button key={oi} onClick={() => handleMCQ(oi)} disabled={isAnswered}
                    className={`w-full text-left p-3 rounded-xl border-2 transition-all flex items-center gap-3 text-sm ${cls}`}>
                    <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">{String.fromCharCode(65+oi)}</span>
                    {opt}
                    {isAnswered && isCorrect && <CheckCircle2 className="w-4 h-4 text-green-400 ml-auto shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      {isFlashcard ? (
        <div className="flex gap-3">
          <button onClick={() => advance("wrong")}
            className="flex-1 py-3 rounded-xl border-2 border-red-500/30 bg-red-500/5 text-red-400 hover:bg-red-500/15 text-sm font-medium transition-all">
            ✗ Didn't Know
          </button>
          <button onClick={() => advance("correct")}
            className="flex-1 py-3 rounded-xl border-2 border-green-500/30 bg-green-500/5 text-green-400 hover:bg-green-500/15 text-sm font-medium transition-all">
            ✓ Got It
          </button>
        </div>
      ) : isFill ? (
        isAnswered ? (
          <button onClick={() => advance(fillCorrect ? "correct" : "wrong")}
            className="w-full py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium transition-colors flex items-center justify-center gap-2">
            {idx + 1 === totalStones ? <>Finish <Trophy className="w-4 h-4" /></> : <>Next <ChevronRight className="w-4 h-4" /></>}
          </button>
        ) : null
      ) : isAnswered ? (
        <button
          onClick={() => {
            const isCorrect = (isCase ? caseQ?.correct : current.correct) === selectedAnswer;
            advance(isCorrect ? "correct" : "wrong");
          }}
          className="w-full py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium transition-colors flex items-center justify-center gap-2"
        >
          {idx + 1 === totalStones ? <>Finish <Trophy className="w-4 h-4" /></> : <>Next <ChevronRight className="w-4 h-4" /></>}
        </button>
      ) : (
        <button disabled className="w-full py-3 rounded-xl bg-[#1B2331] text-[#8A9BB0] text-sm cursor-not-allowed">
          Answer to continue
        </button>
      )}
    </div>
  );
}

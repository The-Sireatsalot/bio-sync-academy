import PageMeta from "../components/PageMeta";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, ChevronLeft, Flame, HelpCircle, Layers, PartyPopper, PenLine } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import { usePathwaysAvailability } from "../lib/pathwayVisibility";

type ReviewGrade = "again" | "hard" | "good" | "easy";

interface ReviewItem {
  id: string;
  kind: "flashcard" | "question" | "fill_blank" | "true_false";
  refId: string;
  front?: string | null;
  back?: string | null;
  question?: string | null;
  options?: string[] | null;
  correct?: number | null;
  explanation?: string | null;
  sourceLabel?: string | null;
}

const GRADE_OPTIONS: { grade: ReviewGrade; label: string; sublabel: string; cls: string }[] = [
  { grade: "again", label: "Didn't Know", sublabel: "This question will come back after a few questions", cls: "border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20" },
  { grade: "hard", label: "Almost", sublabel: "See this question tomorrow", cls: "border-orange-500/30 bg-orange-500/10 text-orange-400 hover:bg-orange-500/20" },
  { grade: "good", label: "Got It", sublabel: "See this question in a few days", cls: "border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20" },
  { grade: "easy", label: "Too Easy", sublabel: "See this question much later", cls: "border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20" },
];

export default function ReviewPage() {
  const { isAuthenticated } = useAuth();
  const { canAccessPathways } = usePathwaysAvailability();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [gradedCount, setGradedCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [fillInput, setFillInput] = useState("");
  const [fillCorrect, setFillCorrect] = useState<boolean | null>(null);

  const { data, isLoading } = useQuery<{ items: ReviewItem[] }>({
    queryKey: ["review-due"],
    queryFn: () => api.review.due(),
    enabled: isAuthenticated,
    staleTime: 5_000,
  });

  const items = data?.items ?? [];
  const current = items[index];

  const grade = async (g: ReviewGrade) => {
    if (!current || busy) return;
    setBusy(true);
    try {
      await api.review.grade({
        kind: current.kind,
        refId: current.refId,
        grade: g,
        front: current.front ?? undefined,
        back: current.back ?? undefined,
        question: current.question ?? undefined,
        options: current.options ?? undefined,
        correct: typeof current.correct === "number" ? current.correct : undefined,
        explanation: current.explanation ?? undefined,
        sourceLabel: current.sourceLabel ?? undefined,
      });
      setGradedCount(c => c + 1);
      setFlipped(false);
      setSelectedOption(null);
      setFillInput("");
      setFillCorrect(null);
      if (index < items.length - 1) {
        setIndex(i => i + 1);
      } else {
        queryClient.invalidateQueries({ queryKey: ["review-due"] });
        queryClient.invalidateQueries({ queryKey: ["review-summary"] });
        setIndex(0);
      }
    } catch {
      toast.error("Could not save your review. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleOptionClick = (idx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);
  };

  const checkFill = () => {
    if (!current) return;
    const expected = (current.back ?? "").toLowerCase().trim();
    const actual = fillInput.toLowerCase().trim();
    const ok = actual === expected
      || (actual.length >= 3 && expected.includes(actual))
      || (expected.length >= 3 && actual.includes(expected));
    setFillCorrect(ok);
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <Flame className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-50" />
        <h1 className="text-2xl font-bold text-white mb-4">Review Queue</h1>
        <p className="text-[#8A9BB0]">Log in to review flashcards and missed questions due today.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <p className="text-[#8A9BB0]">Loading your review queue…</p>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <PartyPopper className="w-12 h-12 text-[#D1A84B] mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-2">All caught up!</h1>
        <p className="text-[#8A9BB0] mb-6">
          {gradedCount > 0 ? `Nice work — you reviewed ${gradedCount} item${gradedCount === 1 ? "" : "s"}.` : "You have no flashcards or questions due for review right now."}
        </p>
        <div className="flex items-center justify-center gap-3">
          <Link to="/flashcards" className="text-[#D1A84B] hover:underline text-sm">Study Flashcards</Link>
          <span className="text-[#4A5568]">·</span>
          {canAccessPathways && <Link to="/pathways" className="text-[#D1A84B] hover:underline text-sm">Continue a Pathway</Link>}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 w-full">
      <PageMeta
        title="Spaced Review — Bio-Sync Academy"
        description="Review your NCLEX flashcards and study items using spaced repetition."
        path="/review"
        noIndex={true}
      />
      <div className="flex items-center justify-between mb-6">
        <Link to="/dashboard" className="flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm">
          <ChevronLeft className="w-4 h-4" /> Back
        </Link>
        <div className="text-[#8A9BB0] text-sm">{index + 1} / {items.length} due</div>
      </div>

      <div className="w-full bg-[#1B2331] rounded-full h-2 mb-8 overflow-hidden">
        <div className="bg-[#D1A84B] h-full rounded-full transition-all" style={{ width: `${(index / items.length) * 100}%` }} />
      </div>

      {current.kind === "flashcard" ? (
        <>
          <div
            className="relative cursor-pointer mb-6"
            style={{ perspective: "1000px" }}
            onClick={() => setFlipped(f => !f)}
          >
            <div
              className="relative transition-transform duration-500"
              style={{ transformStyle: "preserve-3d", transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)", minHeight: "260px" }}
            >
              <div className="absolute inset-0 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col items-center justify-center text-center" style={{ backfaceVisibility: "hidden" }}>
                <div className="flex items-center gap-2 text-xs text-[#8A9BB0] uppercase tracking-wider mb-4 font-medium">
                  <Layers className="w-3.5 h-3.5" /> Flashcard Review
                </div>
                <p className="text-white text-lg font-medium leading-relaxed">{current.front}</p>
                <p className="text-[#8A9BB0] text-xs mt-6">Tap to reveal answer</p>
              </div>
              <div className="absolute inset-0 bg-gradient-to-br from-[#D1A84B]/10 to-[#0D1422] border border-[#D1A84B]/30 rounded-2xl p-8 flex flex-col items-center justify-center text-center" style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
                <div className="text-xs text-[#D1A84B] uppercase tracking-wider mb-4 font-medium">Answer</div>
                <p className="text-white text-base leading-relaxed">{current.back}</p>
              </div>
            </div>
          </div>

          {flipped ? (
            <>
            <p className="text-center text-sm text-[#8A9BB0] mb-2">How confident were you?</p>
            <div className="grid grid-cols-4 gap-2">
              {GRADE_OPTIONS.map(opt => (
                <button
                  key={opt.grade}
                  onClick={() => grade(opt.grade)}
                  disabled={busy}
                  className={`py-3 rounded-xl border font-medium text-sm transition-colors disabled:opacity-50 flex flex-col items-center gap-0.5 ${opt.cls}`}
                >
                  <span>{opt.label}</span>
                  <span className="text-xs font-normal opacity-60">{opt.sublabel}</span>
                </button>
              ))}
            </div>
            </>
          ) : (
            <button onClick={() => setFlipped(true)} className="w-full py-3.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium transition-colors">
              Reveal Answer
            </button>
          )}
        </>
      ) : current.kind === "fill_blank" ? (
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 md:p-8">
          <div className="flex items-center gap-2 text-xs text-[#8A9BB0] uppercase tracking-wider mb-4 font-medium">
            <PenLine className="w-3.5 h-3.5" /> Fill-in-the-Blank {current.sourceLabel ? `· ${current.sourceLabel}` : ""}
          </div>
          <p className="text-white text-lg leading-relaxed mb-6">{current.question}</p>
          {fillCorrect === null ? (
            <div className="flex gap-3 mb-6">
              <input type="text" value={fillInput} onChange={e => setFillInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && fillInput.trim() && checkFill()}
                placeholder="Type your answer…" autoFocus
                className="flex-1 bg-[#070B14] border-2 border-[#1B2331] rounded-xl px-4 py-3 text-white placeholder:text-[#4A5568] outline-none focus:border-[#D1A84B]/50 transition-colors"
              />
              <button onClick={checkFill} disabled={!fillInput.trim()}
                className="px-6 py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 text-white font-medium transition-colors">
                Check
              </button>
            </div>
          ) : (
            <div className={`mb-6 p-4 rounded-xl border font-semibold text-sm flex items-center gap-2 ${fillCorrect ? "border-green-500/30 bg-green-500/10 text-green-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>
              {fillCorrect
                ? <><CheckCircle2 className="w-4 h-4 shrink-0" /> Correct!</>
                : <>✗ Answer: <span className="text-white ml-1">{current.back}</span></>}
            </div>
          )}
          {fillCorrect !== null && (
            <>
              <p className="text-center text-sm text-[#8A9BB0] mb-2">How confident were you?</p>
              <div className="grid grid-cols-4 gap-2">
                {GRADE_OPTIONS.map(opt => (
                  <button key={opt.grade} onClick={() => grade(opt.grade)} disabled={busy}
                    className={`py-3 rounded-xl border font-medium text-sm transition-colors disabled:opacity-50 flex flex-col items-center gap-0.5 ${opt.cls}`}>
                    <span>{opt.label}</span>
                    <span className="text-xs font-normal opacity-60">{opt.sublabel}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 md:p-8">
          <div className="flex items-center gap-2 text-xs text-[#8A9BB0] uppercase tracking-wider mb-4 font-medium">
            <HelpCircle className="w-3.5 h-3.5" /> Missed Question Review {current.sourceLabel ? `· ${current.sourceLabel}` : ""}
          </div>
          <p className="text-white text-lg leading-relaxed mb-6">{current.question}</p>
          <div className="space-y-3 mb-6">
            {current.options?.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === current.correct;
              let cls = "bg-[#070B14] border-[#1B2331] hover:border-[#D1A84B]/40 text-[#8A9BB0] hover:text-white";
              if (selectedOption !== null) {
                if (isCorrect) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                else if (isSelected) cls = "bg-red-500/10 border-red-500/40 text-red-300";
                else cls = "bg-[#070B14] border-[#1B2331] text-[#4A5568]";
              }
              return (
                <button
                  key={idx}
                  onClick={() => handleOptionClick(idx)}
                  disabled={selectedOption !== null}
                  className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-3 ${cls}`}
                >
                  <span className="w-7 h-7 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span className="text-sm leading-snug">{opt}</span>
                  {selectedOption !== null && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-400 ml-auto shrink-0" />}
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <>
              {current.explanation && (
                <div className="p-4 rounded-xl border border-[#1B2331] bg-[#070B14] text-[#8A9BB0] text-sm mb-4">
                  {current.explanation}
                </div>
              )}
              <p className="text-center text-sm text-[#8A9BB0] mb-2">How confident were you?</p>
              <div className="grid grid-cols-4 gap-2">
                {GRADE_OPTIONS.map(opt => (
                  <button
                    key={opt.grade}
                    onClick={() => grade(opt.grade)}
                    disabled={busy}
                    className={`py-3 rounded-xl border font-medium text-sm transition-colors disabled:opacity-50 flex flex-col items-center gap-0.5 ${opt.cls}`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-xs font-normal opacity-60">{opt.sublabel}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

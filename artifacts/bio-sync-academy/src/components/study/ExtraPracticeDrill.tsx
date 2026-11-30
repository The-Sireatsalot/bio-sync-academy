import { useState } from "react";
import { ChevronLeft, RotateCcw, CheckCircle2, XCircle, Layers, HelpCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../lib/api";
import { useAuth } from "../../contexts/AuthContext";
import type { ExtraPracticeFlashcard, ExtraPracticeQuestion } from "../../hooks/useExtraPractice";

type Mode = "flashcards" | "quiz";

interface ExtraPracticeDrillProps {
  title: string;
  flashcards: ExtraPracticeFlashcard[];
  questions: ExtraPracticeQuestion[];
  onExit: () => void;
}

/**
 * Combined flashcard + MCQ drill for AI-generated "extra practice" content.
 * Grades sync through the same SRS review endpoint used by the static decks.
 */
export default function ExtraPracticeDrill({ title, flashcards, questions, onExit }: ExtraPracticeDrillProps) {
  const { isAuthenticated } = useAuth();
  const [mode, setMode] = useState<Mode>(flashcards.length > 0 ? "flashcards" : "quiz");

  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState(0);

  const card = flashcards[cardIdx];
  const question = questions[qIdx];

  const submitGrade = async (item: ExtraPracticeFlashcard | ExtraPracticeQuestion, kind: "flashcard" | "question", grade: "again" | "hard" | "good" | "easy") => {
    if (!isAuthenticated) return;
    try {
      await api.review.grade({
        kind,
        refId: item.refId,
        grade,
        ...(kind === "flashcard"
          ? { front: (item as ExtraPracticeFlashcard).front, back: (item as ExtraPracticeFlashcard).back }
          : {
              question: (item as ExtraPracticeQuestion).question,
              options: (item as ExtraPracticeQuestion).options,
              correct: (item as ExtraPracticeQuestion).correct,
              explanation: (item as ExtraPracticeQuestion).explanation ?? undefined,
            }),
        sourceLabel: title,
      });
    } catch {
      // local study flow should not be blocked by SRS sync issues
    }
  };

  const nextCard = () => {
    setFlipped(false);
    if (cardIdx < flashcards.length - 1) {
      setTimeout(() => setCardIdx(c => c + 1), 150);
    } else if (questions.length > 0) {
      setMode("quiz");
    } else {
      toast.success("Flashcards complete!");
      onExit();
    }
  };

  const handleKnow = () => { submitGrade(card, "flashcard", "good"); nextCard(); };
  const handleStudyMore = () => { submitGrade(card, "flashcard", "again"); nextCard(); };
  const resetCards = () => { setCardIdx(0); setFlipped(false); };

  const handleSelectOption = (i: number) => {
    if (answered) return;
    setSelected(i);
    setAnswered(true);
    const correct = i === question.correct;
    if (correct) setScore(s => s + 1);
    submitGrade(question, "question", correct ? "good" : "again");
  };

  const nextQuestion = () => {
    setSelected(null);
    setAnswered(false);
    if (qIdx < questions.length - 1) {
      setQIdx(q => q + 1);
    } else {
      toast.success(`Quiz complete! ${score + (selected === question.correct ? 1 : 0)}/${questions.length} correct.`);
      onExit();
    }
  };

  const showTabs = flashcards.length > 0 && questions.length > 0;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-4">
        <button onClick={onExit} className="flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm">
          <ChevronLeft className="w-4 h-4" /> Close
        </button>
        <h3 className="text-white font-bold text-sm truncate max-w-[50%]">{title}</h3>
        {mode === "flashcards" ? (
          <button onClick={resetCards} className="flex items-center gap-1.5 text-[#8A9BB0] hover:text-white transition-colors text-sm">
            <RotateCcw className="w-3.5 h-3.5" /> Restart
          </button>
        ) : <span className="w-16" />}
      </div>

      {showTabs && (
        <div className="inline-flex items-center bg-[#070B14] border border-[#1B2331] rounded-xl p-1 mb-5">
          <button
            onClick={() => setMode("flashcards")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors ${
              mode === "flashcards" ? "bg-[#D1A84B] text-white" : "text-[#8A9BB0] hover:text-white"
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Flashcards ({flashcards.length})
          </button>
          <button
            onClick={() => setMode("quiz")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors ${
              mode === "quiz" ? "bg-purple-600 text-white" : "text-[#8A9BB0] hover:text-white"
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" /> Quiz ({questions.length})
          </button>
        </div>
      )}

      {mode === "flashcards" && card && (
        <>
          <div className="text-[#8A9BB0] text-sm text-right mb-2">{cardIdx + 1} / {flashcards.length}</div>
          <div className="w-full bg-[#1B2331] rounded-full h-2 mb-6 overflow-hidden">
            <div className="bg-[#D1A84B] h-full rounded-full transition-all duration-300" style={{ width: `${(cardIdx / flashcards.length) * 100}%` }} />
          </div>
          <div className="relative cursor-pointer mb-6" style={{ perspective: "1000px" }} onClick={() => setFlipped(f => !f)}>
            <div
              className="relative transition-transform duration-500"
              style={{ transformStyle: "preserve-3d", transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)", minHeight: "260px" }}
            >
              <div className="absolute inset-0 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col items-center justify-center text-center" style={{ backfaceVisibility: "hidden" }}>
                <div className="text-xs text-[#8A9BB0] uppercase tracking-wider mb-4 font-medium">Question</div>
                <p className="text-white text-lg font-medium leading-relaxed">{card.front}</p>
                <p className="text-[#8A9BB0] text-xs mt-6">Tap to reveal answer</p>
              </div>
              <div
                className="absolute inset-0 bg-gradient-to-br from-[#D1A84B]/10 to-[#0D1422] border border-[#D1A84B]/30 rounded-2xl p-8 flex flex-col items-center justify-center text-center"
                style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
              >
                <div className="text-xs text-[#D1A84B] uppercase tracking-wider mb-4 font-medium">Answer</div>
                <p className="text-white text-base leading-relaxed">{card.back}</p>
              </div>
            </div>
          </div>
          {flipped ? (
            <div className="flex gap-3">
              <button onClick={handleStudyMore} className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 font-medium transition-colors">
                <XCircle className="w-5 h-5" /> Study More
              </button>
              <button onClick={handleKnow} className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl border border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20 font-medium transition-colors">
                <CheckCircle2 className="w-5 h-5" /> Got It
              </button>
            </div>
          ) : (
            <button onClick={() => setFlipped(true)} className="w-full py-3.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium transition-colors">
              Reveal Answer
            </button>
          )}
        </>
      )}

      {mode === "quiz" && question && (
        <>
          <div className="text-[#8A9BB0] text-sm text-right mb-2">{qIdx + 1} / {questions.length}</div>
          <div className="w-full bg-[#1B2331] rounded-full h-2 mb-6 overflow-hidden">
            <div className="bg-purple-500 h-full rounded-full transition-all duration-300" style={{ width: `${(qIdx / questions.length) * 100}%` }} />
          </div>
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-4">
            <p className="text-white font-medium leading-relaxed">{question.question}</p>
          </div>
          <div className="space-y-2.5 mb-5">
            {question.options.map((opt, i) => {
              const isCorrect = i === question.correct;
              const isSelected = i === selected;
              let cls = "border-[#1B2331] bg-[#0D1422] text-[#8A9BB0] hover:border-purple-500/40 hover:text-white";
              if (answered) {
                if (isCorrect) cls = "border-green-500/40 bg-green-500/10 text-green-300";
                else if (isSelected) cls = "border-red-500/40 bg-red-500/10 text-red-300";
                else cls = "border-[#1B2331] bg-[#0D1422] text-[#4A5568]";
              }
              return (
                <button
                  key={i}
                  onClick={() => handleSelectOption(i)}
                  disabled={answered}
                  className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-colors ${cls}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {answered && (
            <div className={`rounded-xl border mb-5 overflow-hidden ${
              selected === question.correct ? "border-green-500/30" : "border-red-500/30"
            }`}>
              <div className={`px-4 py-3 flex items-center gap-2 font-semibold text-sm ${
                selected === question.correct
                  ? "bg-green-500/15 text-green-300"
                  : "bg-red-500/15 text-red-300"
              }`}>
                {selected === question.correct ? (
                  <><CheckCircle2 className="w-4 h-4 shrink-0" /> Correct</>
                ) : (
                  <><XCircle className="w-4 h-4 shrink-0" /> Incorrect — the answer was {String.fromCharCode(65 + question.correct)}</>
                )}
              </div>
              {question.explanation && (
                <div className="px-4 py-3 bg-[#070B14]">
                  <p className="text-xs font-semibold text-[#8A9BB0] uppercase tracking-wider mb-1.5">Explanation</p>
                  <p className="text-[#C4CDD8] text-sm leading-relaxed">{question.explanation}</p>
                </div>
              )}
            </div>
          )}
          {answered && (
            <button onClick={nextQuestion} className="w-full py-3.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium transition-colors">
              {qIdx === questions.length - 1 ? "Finish" : "Next Question"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

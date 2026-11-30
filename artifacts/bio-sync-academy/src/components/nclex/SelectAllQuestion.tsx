import { useState } from "react";
import { CheckCircle2, XCircle, Square, CheckSquare, AlertCircle } from "lucide-react";
import type { SelectAllQuestion as SATAQuestion, QuestionAnswerResult } from "../../types/nclexQuestion";
import { optionClass, parseOption } from "./optionStyles";
import { api } from "../../lib/api";

export default function SelectAllQuestion({
  question,
  isRevealed,
  onSubmit,
  gradeId,
}: {
  question: SATAQuestion;
  isRevealed: boolean;
  onSubmit: (result: QuestionAnswerResult) => void;
  gradeId?: string;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [grading, setGrading] = useState(false);
  const [subResults, setSubResults] = useState<Record<string, "correct" | "incorrect" | "missed"> | null>(null);
  // Stores the correct letters returned by the server after grading.
  // question.correct is stripped from the payload before delivery.
  const [revealCorrectLetters, setRevealCorrectLetters] = useState<string[] | null>(null);
  const options = question.options.map(parseOption);

  const toggle = (letter: string) => {
    if (isRevealed || grading) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(letter)) next.delete(letter);
      else next.add(letter);
      return next;
    });
  };

  const submit = async () => {
    if (selected.size === 0 || grading) return;
    setGrading(true);
    try {
      const server = await api.nclex.gradeAnswer(gradeId ?? question.id, { letters: [...selected] });
      const correctLetters = server.correctAnswer as string[] | undefined;
      if (correctLetters) setRevealCorrectLetters(correctLetters);
      const correctSet = new Set(correctLetters ?? []);
      if (server.subResults && typeof server.subResults === "object") {
        setSubResults(server.subResults as unknown as Record<string, "correct" | "incorrect" | "missed">);
      }
      const summary = options
        .filter((o) => selected.has(o.letter))
        .map((o) => `${o.letter}. ${o.text}`)
        .join("; ");
      const correctSummary = options
        .filter((o) => correctSet.has(o.letter))
        .map((o) => `${o.letter}. ${o.text}`)
        .join("; ");
      onSubmit({ correct: server.correct, summary, correctSummary: server.correct ? undefined : correctSummary });
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-[#8A9BB0] text-xs italic">Select all options that apply, then submit.</p>
      {options.map((opt) => {
        const isSelected = selected.has(opt.letter);
        const sr = subResults?.[opt.letter];

        let state: "idle" | "selected" | "correct" | "incorrect" | "missed" | "muted" = isSelected ? "selected" : "idle";
        let Icon = isSelected
          ? <CheckSquare className="w-5 h-5 shrink-0" />
          : <Square className="w-5 h-5 shrink-0" />;

        if (isRevealed) {
          if (sr === "correct") {
            state = "correct";
            Icon = <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />;
          } else if (sr === "incorrect") {
            state = "incorrect";
            Icon = <XCircle className="w-5 h-5 text-red-500 shrink-0" />;
          } else if (sr === "missed") {
            state = "missed";
            Icon = <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />;
          } else {
            // Fall back to revealCorrectLetters from server response (question.correct is stripped)
            const isCorrectOpt = revealCorrectLetters ? revealCorrectLetters.includes(opt.letter) : false;
            if (isCorrectOpt) {
              state = "correct";
              Icon = <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />;
            } else if (isSelected) {
              state = "incorrect";
              Icon = <XCircle className="w-5 h-5 text-red-500 shrink-0" />;
            } else {
              state = "muted";
              Icon = <Square className="w-5 h-5 shrink-0 opacity-40" />;
            }
          }
        }

        return (
          <button
            key={opt.letter}
            disabled={isRevealed || grading}
            onClick={() => toggle(opt.letter)}
            className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-4 ${optionClass(state)}`}
          >
            {Icon}
            <span className="flex-1 text-sm md:text-base leading-snug">
              <span className="font-semibold">{opt.letter}.</span> {opt.text}
            </span>
            {isRevealed && sr === "missed" && (
              <span className="text-xs font-semibold text-amber-400 shrink-0">missed</span>
            )}
          </button>
        );
      })}
      {isRevealed && subResults && (
        <div className="rounded-lg bg-[#0D1422] border border-[#1B2331] p-3 text-xs text-[#8A9BB0] space-y-1">
          <p className="font-semibold text-white text-xs mb-1">Score breakdown</p>
          {options.map((opt) => {
            const sr = subResults[opt.letter];
            if (!sr) return null;
            return (
              <div key={opt.letter} className="flex items-center gap-2">
                {sr === "correct" && <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />}
                {sr === "incorrect" && <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                {sr === "missed" && <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                <span className={sr === "correct" ? "text-green-400" : sr === "incorrect" ? "text-red-400" : "text-amber-400"}>
                  {opt.letter}.
                </span>
                <span className="text-[#8A9BB0]">
                  {sr === "correct" && "Selected — correct"}
                  {sr === "incorrect" && "Selected — incorrect"}
                  {sr === "missed" && "Not selected — should have been"}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {!isRevealed && (
        <button
          onClick={submit}
          disabled={selected.size === 0 || grading}
          className="w-full bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-xl font-semibold text-sm transition-colors"
        >
          Submit Answer
        </button>
      )}
    </div>
  );
}

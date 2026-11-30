import { useState } from "react";
import { CheckCircle2, XCircle, TrendingUp } from "lucide-react";
import type { TrendQuestion as TrendQ, QuestionAnswerResult } from "../../types/nclexQuestion";
import { optionClass, parseOption } from "./optionStyles";
import { api } from "../../lib/api";

export default function TrendQuestion({
  question,
  isRevealed,
  selectedLetter,
  onSelect,
  gradeId,
}: {
  question: TrendQ;
  isRevealed: boolean;
  selectedLetter: string | null;
  onSelect: (letter: string, result: QuestionAnswerResult) => void;
  gradeId?: string;
}) {
  const [grading, setGrading] = useState(false);
  // Stores the correct letter returned by the server after grading.
  // trend.correct is stripped from the payload before delivery.
  const [revealCorrect, setRevealCorrect] = useState<string | undefined>(undefined);

  if (!question.trend || !Array.isArray(question.trend.timeline) || question.trend.timeline.length === 0 || !Array.isArray(question.trend.options)) {
    return <p className="text-[#8A9BB0] text-sm italic">Question data unavailable.</p>;
  }

  const { timeline, metricLabel, unit, options } = question.trend;
  const max = Math.max(...timeline.map((t) => t.value));
  const min = Math.min(...timeline.map((t) => t.value));
  const range = max - min || 1;
  const parsed = options.map(parseOption);

  const handleClick = async (opt: { letter: string; text: string }) => {
    if (isRevealed || grading) return;
    setGrading(true);
    try {
      const server = await api.nclex.gradeAnswer(gradeId ?? question.id, { letter: opt.letter });
      const correctLetter = server.correctAnswer as string | undefined;
      setRevealCorrect(correctLetter);
      onSelect(opt.letter, {
        correct: server.correct,
        summary: `${opt.letter}. ${opt.text}`,
        correctSummary: server.correct
          ? undefined
          : `${correctLetter}. ${parsed.find((o) => o.letter === correctLetter)?.text ?? ""}`,
      });
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4">
        <h4 className="text-white text-sm font-semibold mb-3 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#D1A84B]" />
          {metricLabel} {unit && <span className="text-[#8A9BB0] font-normal">({unit})</span>}
        </h4>
        <div className="flex items-end gap-3 h-32">
          {timeline.map((point, i) => {
            const heightPct = 15 + ((point.value - min) / range) * 85;
            return (
              <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
                <span className="text-xs text-white font-semibold">{point.value}</span>
                <div
                  className="w-full max-w-10 rounded-t-md bg-[#D1A84B]/60"
                  style={{ height: `${heightPct}%` }}
                />
                <span className="text-[10px] text-[#8A9BB0] text-center leading-tight">{point.time}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        {parsed.map((opt) => {
          const isSelected = selectedLetter === opt.letter;
          // Use server-returned correct letter for reveal; trend.correct is stripped.
          const isCorrectOpt = isRevealed && opt.letter === revealCorrect;
          let state: "idle" | "correct" | "incorrect" | "muted" = "idle";
          let Icon = null;
          if (isRevealed) {
            if (isCorrectOpt) {
              state = "correct";
              Icon = <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />;
            } else if (isSelected) {
              state = "incorrect";
              Icon = <XCircle className="w-5 h-5 text-red-500 shrink-0" />;
            } else {
              state = "muted";
            }
          }
          return (
            <button
              key={opt.letter}
              disabled={isRevealed || grading}
              onClick={() => handleClick(opt)}
              className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-4 ${optionClass(state)}`}
            >
              <span className="w-7 h-7 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">
                {opt.letter}
              </span>
              <span className="flex-1 text-sm md:text-base leading-snug">{opt.text}</span>
              {Icon}
            </button>
          );
        })}
      </div>
    </div>
  );
}

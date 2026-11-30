import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import type { MultipleChoiceQuestion as MCQuestion, QuestionAnswerResult } from "../../types/nclexQuestion";
import { optionClass, parseOption } from "./optionStyles";
import { api } from "../../lib/api";

export default function MultipleChoiceQuestion({
  question,
  isRevealed,
  selectedLetter,
  onSelect,
  gradeId,
}: {
  question: MCQuestion;
  isRevealed: boolean;
  selectedLetter: string | null;
  onSelect: (letter: string, result: QuestionAnswerResult) => void;
  gradeId?: string;
}) {
  const options = question.options.map(parseOption);
  const [grading, setGrading] = useState(false);
  // Stores the correct letter returned by the server after grading.
  // question.correct is stripped from the payload before delivery.
  const [revealCorrect, setRevealCorrect] = useState<string | undefined>(undefined);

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
          : `${correctLetter}. ${options.find((o) => o.letter === correctLetter)?.text ?? ""}`,
      });
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="space-y-3">
      {options.map((opt) => {
        const isSelected = selectedLetter === opt.letter;
        // Use the server-returned correct letter; falls back gracefully to undefined if not yet graded.
        const isCorrect = isRevealed && opt.letter === revealCorrect;
        let state: "idle" | "correct" | "incorrect" | "muted" = "idle";
        let Icon = null;
        if (isRevealed) {
          if (isCorrect) {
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
  );
}

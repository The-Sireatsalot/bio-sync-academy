import { useState } from "react";
import type { ClozeQuestion as ClozeQ, QuestionAnswerResult } from "../../types/nclexQuestion";
import { api } from "../../lib/api";

export default function ClozeQuestion({
  question,
  isRevealed,
  onSubmit,
  gradeId,
}: {
  question: ClozeQ;
  isRevealed: boolean;
  onSubmit: (result: QuestionAnswerResult) => void;
  gradeId?: string;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [grading, setGrading] = useState(false);
  // Stores the correct values returned by the server after grading.
  // blank.correct is stripped from the payload before delivery.
  const [correctValues, setCorrectValues] = useState<Record<string, string> | null>(null);

  if (!question.cloze || !Array.isArray(question.cloze.blanks) || question.cloze.blanks.length === 0) {
    throw new Error("Cloze question is missing required data fields.");
  }

  const blanksById = Object.fromEntries(question.cloze.blanks.map((b) => [b.id, b]));
  const allFilled = question.cloze.blanks.every((b) => values[b.id]);

  const submit = async () => {
    if (!allFilled || grading) return;
    setGrading(true);
    try {
      const server = await api.nclex.gradeAnswer(gradeId ?? question.id, { values });
      const correctAnswer = server.correctAnswer as Record<string, string> | undefined;
      if (correctAnswer) setCorrectValues(correctAnswer);
      const summary = question.cloze.blanks.map((b) => values[b.id]).join(" / ");
      const correctSummary = server.correct || !correctAnswer
        ? undefined
        : question.cloze.blanks.map((b) => correctAnswer[b.id]).join(" / ");
      onSubmit({ correct: server.correct, summary, correctSummary });
    } finally {
      setGrading(false);
    }
  };

  const parts = question.cloze.template.split(/(\{\{[^}]+\}\})/g);

  return (
    <div className="space-y-5">
      <p className="text-[#8A9BB0] text-xs italic">Fill in each blank, then submit.</p>
      <p className="text-white text-base md:text-lg leading-relaxed">
        {parts.map((part, i) => {
          const match = part.match(/^\{\{([^}]+)\}\}$/);
          if (!match) return <span key={i}>{part}</span>;
          const blank = blanksById[match[1]];
          if (!blank) return <span key={i}>{part}</span>;
          const value = values[blank.id];
          // Use server-returned correct value for highlighting; blank.correct is stripped.
          const isBlankCorrect = correctValues ? value === correctValues[blank.id] : false;
          return (
            <select
              key={i}
              disabled={isRevealed || grading}
              value={value ?? ""}
              onChange={(e) => setValues((prev) => ({ ...prev, [blank.id]: e.target.value }))}
              className={`mx-1 px-3 py-1.5 rounded-lg border-2 text-sm font-medium bg-[#0D1422] focus:outline-none ${
                isRevealed
                  ? isBlankCorrect
                    ? "border-green-500/50 text-green-300"
                    : "border-red-500/50 text-red-300"
                  : "border-[#D1A84B]/40 text-[#D1A84B]"
              }`}
            >
              <option value="" disabled>
                Select...
              </option>
              {blank.choices.map((choice) => (
                <option key={choice} value={choice}>
                  {choice}
                </option>
              ))}
            </select>
          );
        })}
      </p>
      {isRevealed && correctValues && (
        <div className="space-y-1.5">
          {question.cloze.blanks.map((b) => (
            <p key={b.id} className="text-xs text-[#8A9BB0]">
              Correct: <span className="text-green-300 font-medium">{correctValues[b.id]}</span>
            </p>
          ))}
        </div>
      )}
      {!isRevealed && (
        <button
          onClick={submit}
          disabled={!allFilled || grading}
          className="w-full bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-xl font-semibold text-sm transition-colors"
        >
          Submit Answer
        </button>
      )}
    </div>
  );
}

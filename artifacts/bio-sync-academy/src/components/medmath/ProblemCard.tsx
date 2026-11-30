import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import NumericInput from "./NumericInput";
import WorkedSolution from "./WorkedSolution";
import type { MedMathStep } from "../../../../api-server/src/lib/medMath/types";

interface ProblemCardProps {
  stem: string;
  question: string;
  answerType: "numeric" | "multiple_choice";
  unit?: string | null;
  options?: string[] | null;
  /** Call with the student's raw answer string (numeric text or option string). */
  onSubmit: (answer: string) => void;
  /** Set after the server grades the attempt. */
  result?: {
    correct: boolean;
    correctAnswer: string | number;
    unit: string | null;
    steps: MedMathStep[];
  } | null;
  /** Lock inputs once the student has submitted. */
  submitted: boolean;
}

export default function ProblemCard({
  stem,
  question,
  answerType,
  unit,
  options,
  onSubmit,
  result,
  submitted,
}: ProblemCardProps) {
  const [numericValue, setNumericValue] = useState("");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);

  const canSubmit = submitted
    ? false
    : answerType === "numeric"
    ? numericValue.trim() !== "" && !isNaN(Number(numericValue))
    : selectedOption !== null;

  const handleSubmit = () => {
    if (!canSubmit) return;
    if (answerType === "numeric") {
      onSubmit(numericValue.trim());
    } else {
      onSubmit(selectedOption!);
    }
  };

  const handleOptionClick = (opt: string) => {
    if (submitted) return;
    setSelectedOption(opt);
  };

  return (
    <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 md:p-8 space-y-6">
      {/* Clinical stem */}
      <div className="bg-[#070B14] border border-[#1B2331]/60 rounded-xl px-5 py-4">
        <p className="text-xs text-[#8A9BB0] uppercase tracking-wider font-semibold mb-2">Clinical Scenario</p>
        <p className="text-[#C8D6E5] text-sm leading-relaxed">{stem}</p>
      </div>

      {/* Question */}
      <p className="text-white text-lg font-medium leading-relaxed">{question}</p>

      {/* Answer input */}
      {answerType === "numeric" ? (
        <NumericInput
          value={numericValue}
          onChange={setNumericValue}
          onSubmit={handleSubmit}
          unit={unit}
          disabled={submitted}
        />
      ) : (
        <div className="space-y-2.5">
          {(options ?? []).map((opt, idx) => {
            const isSelected = selectedOption === opt;
            const isCorrect = result && opt === String(result.correctAnswer);
            const isWrong = result && isSelected && !result.correct;

            let cls = "bg-[#070B14] border-[#1B2331] text-[#8A9BB0] hover:border-[#D1A84B]/40 hover:text-white";
            if (submitted && isCorrect) cls = "bg-green-500/10 border-green-500/40 text-green-300";
            else if (submitted && isWrong) cls = "bg-red-500/10 border-red-500/40 text-red-300";
            else if (!submitted && isSelected) cls = "bg-[#D1A84B]/10 border-[#D1A84B]/50 text-[#D1A84B]";
            else if (submitted) cls = "bg-[#070B14] border-[#1B2331] text-[#4A5568]";

            return (
              <button
                key={idx}
                onClick={() => handleOptionClick(opt)}
                disabled={submitted}
                className={`w-full text-left px-4 py-3.5 rounded-xl border-2 transition-all flex items-center gap-3 ${cls} disabled:cursor-default`}
              >
                <span className="w-7 h-7 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="text-sm leading-snug flex-1">{opt}</span>
                {submitted && isCorrect && <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />}
                {submitted && isWrong && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Submit button */}
      {!submitted && (
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="w-full py-3.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 disabled:cursor-not-allowed text-[#070B14] font-semibold transition-colors"
        >
          Submit Answer
        </button>
      )}

      {/* Result feedback */}
      {submitted && result && (
        <div
          className={`flex items-start gap-3 px-4 py-3.5 rounded-xl border ${
            result.correct
              ? "bg-green-500/10 border-green-500/30"
              : "bg-red-500/10 border-red-500/30"
          }`}
        >
          {result.correct
            ? <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
            : <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          }
          <div>
            <p className={`font-semibold text-sm ${result.correct ? "text-green-300" : "text-red-300"}`}>
              {result.correct ? "Correct!" : "Incorrect"}
            </p>
            {!result.correct && (
              <p className="text-xs text-[#8A9BB0] mt-0.5">
                Correct answer:{" "}
                <span className="text-white font-mono font-medium">
                  {result.correctAnswer}
                  {result.unit ? ` ${result.unit}` : ""}
                </span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Worked solution */}
      {submitted && result && (
        <WorkedSolution steps={result.steps} defaultExpanded={!result.correct} />
      )}
    </div>
  );
}

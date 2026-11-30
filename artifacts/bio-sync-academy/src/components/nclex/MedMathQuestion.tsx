import { useState } from "react";
import { CheckCircle2, XCircle, Calculator } from "lucide-react";
import WorkedSolution from "../medmath/WorkedSolution";
import type { MedMathNclexQuestion, QuestionAnswerResult } from "../../types/nclexQuestion";
import { api } from "../../lib/api";

interface Props {
  question: MedMathNclexQuestion;
  isRevealed: boolean;
  onSubmit: (result: QuestionAnswerResult) => void;
}

export default function MedMathQuestion({ question, isRevealed, onSubmit }: Props) {
  const [stepInputs, setStepInputs] = useState<string[]>(() => question.steps.map(() => ""));
  const [finalAnswer, setFinalAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [grading, setGrading] = useState(false);
  const [gradeResult, setGradeResult] = useState<{
    correct: boolean;
    correctAnswer: number;
    unit: string | null;
    steps: typeof question.steps;
  } | null>(null);

  const canSubmit = !submitted && !grading && finalAnswer.trim() !== "" && !isNaN(Number(finalAnswer));

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setGrading(true);
    setSubmitted(true);
    try {
      const res = await api.nclex.gradeAnswer(question.id, { value: finalAnswer.trim() });
      setGradeResult({
        correct: res.correct,
        correctAnswer: (res.correctAnswer as number) ?? 0,
        unit: res.unit ?? question.unit ?? null,
        steps: res.steps ?? question.steps,
      });
      const answerDisplay = `${finalAnswer.trim()} ${res.unit ?? question.unit ?? ""}`.trim();
      onSubmit({
        correct: res.correct,
        summary: answerDisplay,
        correctSummary: res.correct ? undefined : `${(res.correctAnswer as number) ?? 0} ${res.unit ?? question.unit ?? ""}`.trim(),
      });
    } catch {
      setSubmitted(false);
    } finally {
      setGrading(false);
    }
  };

  const revealed = isRevealed || (submitted && gradeResult !== null);

  return (
    <div className="space-y-5">
      {/* Clinical stem */}
      <div className="bg-[#070B14] border border-[#1B2331]/60 rounded-xl px-5 py-4">
        <p className="text-xs text-[#8A9BB0] uppercase tracking-wider font-semibold mb-2">Clinical Scenario</p>
        <p className="text-[#C8D6E5] text-sm leading-relaxed">{question.stem}</p>
      </div>

      {/* Question prompt */}
      <p className="text-white text-base font-medium leading-relaxed">{question.question}</p>

      {/* Formula hint */}
      {question.formula && (
        <div className="flex items-start gap-2.5 bg-[#D1A84B]/5 border border-[#D1A84B]/20 rounded-xl px-4 py-3">
          <Calculator className="w-4 h-4 text-[#D1A84B] shrink-0 mt-0.5" />
          <p className="text-[#D1A84B] text-sm font-mono">{question.formula}</p>
        </div>
      )}

      {/* Show-your-work step inputs */}
      {question.steps.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs text-[#8A9BB0] uppercase tracking-wider font-semibold">Show Your Work (optional)</p>
          {question.steps.map((step, i) => (
            <div key={i} className="flex gap-3 items-start">
              <div className="shrink-0 w-7 h-7 rounded-full bg-[#1B2331] border border-[#1B2331] flex items-center justify-center text-xs font-bold text-[#8A9BB0] mt-0.5">
                {i + 1}
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <p className="text-xs text-[#C8D6E5] font-medium">{step.label}: <span className="text-[#8A9BB0] font-normal">{step.description}</span></p>
                <input
                  type="text"
                  value={stepInputs[i]}
                  onChange={e => {
                    const next = [...stepInputs];
                    next[i] = e.target.value;
                    setStepInputs(next);
                  }}
                  disabled={submitted}
                  placeholder="Your calculation…"
                  className="w-full bg-[#070B14] border border-[#1B2331] rounded-lg px-3 py-2 text-sm text-white placeholder-[#4A5568] focus:outline-none focus:border-[#D1A84B]/50 disabled:opacity-50 disabled:cursor-not-allowed font-mono"
                />
                {/* Show correct step value after reveal */}
                {revealed && gradeResult && (
                  <div className="flex gap-2 mt-1">
                    {stepInputs[i].trim() && (
                      <span className="text-xs text-[#8A9BB0]">
                        Your answer: <span className="font-mono text-white">{stepInputs[i]}</span>
                      </span>
                    )}
                    {gradeResult.steps[i] && (
                      <span className="text-xs text-[#8A9BB0]">
                        {stepInputs[i].trim() && " · "}
                        Correct: <span className="font-mono text-green-400">{gradeResult.steps[i].calculation} = {gradeResult.steps[i].result}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Final answer input */}
      <div className="space-y-2">
        <p className="text-xs text-[#8A9BB0] uppercase tracking-wider font-semibold">Final Answer</p>
        <div className="flex items-center gap-3">
          <input
            type="text"
            inputMode="decimal"
            value={finalAnswer}
            onChange={e => setFinalAnswer(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") handleSubmit(); }}
            disabled={submitted}
            placeholder="Enter your answer…"
            className="flex-1 bg-[#070B14] border-2 border-[#1B2331] rounded-xl px-4 py-3 text-white text-base font-mono placeholder-[#4A5568] focus:outline-none focus:border-[#D1A84B]/50 disabled:opacity-50 disabled:cursor-not-allowed"
          />
          {question.unit && (
            <span className="shrink-0 text-sm text-[#8A9BB0] font-mono bg-[#1B2331] px-3 py-3 rounded-xl border border-[#1B2331]">
              {question.unit}
            </span>
          )}
        </div>
      </div>

      {/* Submit button */}
      {!submitted && (
        <button
          onClick={handleSubmit}
          disabled={!canSubmit || grading}
          className="w-full py-3.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 disabled:cursor-not-allowed text-[#070B14] font-semibold transition-colors"
        >
          {grading ? "Checking…" : "Submit Answer"}
        </button>
      )}

      {/* Result feedback */}
      {revealed && gradeResult && (
        <div className={`flex items-start gap-3 px-4 py-3.5 rounded-xl border ${
          gradeResult.correct
            ? "bg-green-500/10 border-green-500/30"
            : "bg-red-500/10 border-red-500/30"
        }`}>
          {gradeResult.correct
            ? <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
            : <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          }
          <div>
            <p className={`font-semibold text-sm ${gradeResult.correct ? "text-green-300" : "text-red-300"}`}>
              {gradeResult.correct ? "Correct!" : "Incorrect"}
            </p>
            {!gradeResult.correct && (
              <p className="text-xs text-[#8A9BB0] mt-0.5">
                Correct answer:{" "}
                <span className="text-white font-mono font-medium">
                  {gradeResult.correctAnswer}
                  {gradeResult.unit ? ` ${gradeResult.unit}` : ""}
                </span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Worked solution */}
      {revealed && gradeResult && gradeResult.steps.length > 0 && (
        <WorkedSolution steps={gradeResult.steps} defaultExpanded={!gradeResult.correct} />
      )}

      {/* Rationale */}
      {revealed && question.rationale && (
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-3">
          <p className="text-xs text-[#8A9BB0] uppercase tracking-wider font-semibold mb-1.5">Clinical Rationale</p>
          <p className="text-[#C8D6E5] text-sm leading-relaxed">{question.rationale}</p>
        </div>
      )}
    </div>
  );
}

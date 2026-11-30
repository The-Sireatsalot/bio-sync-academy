import { useState } from "react";
import { FileText } from "lucide-react";
import type { CaseStudyQuestion as CaseStudyQ, QuestionAnswerResult } from "../../types/nclexQuestion";
import MultipleChoiceQuestion from "./MultipleChoiceQuestion";
import SelectAllQuestion from "./SelectAllQuestion";

export default function CaseStudyQuestion({
  question,
  isRevealed,
  onSubmit,
}: {
  question: CaseStudyQ;
  isRevealed: boolean;
  onSubmit: (result: QuestionAnswerResult) => void;
}) {
  const { tabs = [], subQuestions = [] } = question.caseStudy ?? {};
  const [activeTab, setActiveTab] = useState(tabs[0]?.id);
  const [answers, setAnswers] = useState<Record<number, { correct: boolean; summary: string }>>({});
  const [mcSelections, setMcSelections] = useState<Record<number, string | null>>({});

  if (!question.caseStudy || subQuestions.length === 0) {
    throw new Error("CaseStudy question is missing required data fields.");
  }

  const allAnswered = subQuestions.every((_, i) => answers[i] !== undefined);

  const recordAnswer = (index: number, result: QuestionAnswerResult) => {
    if (answers[index] !== undefined) return;
    const next = { ...answers, [index]: { correct: result.correct, summary: result.summary } };
    setAnswers(next);
    if (Object.keys(next).length === subQuestions.length) {
      const allCorrect = Object.values(next).every((a) => a.correct);
      onSubmit({
        correct: allCorrect,
        summary: subQuestions.map((_, i) => next[i]?.summary).join(" | "),
        correctSummary: allCorrect ? undefined : "See per-question rationale below",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex gap-1.5 mb-3 flex-wrap">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? "bg-[#D1A84B]/10 border-[#D1A84B]/50 text-[#D1A84B]"
                  : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              {tab.title}
            </button>
          ))}
        </div>
        <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4 text-sm text-[#8A9BB0] leading-relaxed whitespace-pre-line">
          {tabs.find((t) => t.id === activeTab)?.content}
        </div>
      </div>

      <div className="space-y-6">
        {subQuestions.map((sub, i) => {
          const subRevealed = isRevealed || answers[i] !== undefined;
          return (
            <div key={sub.id} className="border-t border-[#1B2331] pt-5 first:border-t-0 first:pt-0">
              <p className="text-white text-sm md:text-base font-medium mb-3">
                {i + 1}. {sub.stem}
              </p>
              {sub.type === "select-all" ? (
                <SelectAllQuestion
                  question={sub}
                  isRevealed={subRevealed}
                  onSubmit={(result) => recordAnswer(i, result)}
                  gradeId={`${question.id}::${i}`}
                />
              ) : (
                <MultipleChoiceQuestion
                  question={sub}
                  isRevealed={subRevealed}
                  selectedLetter={mcSelections[i] ?? null}
                  onSelect={(letter, result) => {
                    setMcSelections((prev) => ({ ...prev, [i]: letter }));
                    recordAnswer(i, result);
                  }}
                  gradeId={`${question.id}::${i}`}
                />
              )}
            </div>
          );
        })}
      </div>
      {!allAnswered && !isRevealed && (
        <p className="text-[#4A5568] text-xs italic">Answer all sub-questions to complete this case study.</p>
      )}
    </div>
  );
}

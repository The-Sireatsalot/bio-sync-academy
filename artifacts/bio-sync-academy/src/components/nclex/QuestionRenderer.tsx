import type { NclexQuestion, QuestionAnswerResult } from "../../types/nclexQuestion";
import MultipleChoiceQuestion from "./MultipleChoiceQuestion";
import SelectAllQuestion from "./SelectAllQuestion";
import BowTieQuestion from "./BowTieQuestion";
import ClozeQuestion from "./ClozeQuestion";
import DragDropQuestion from "./DragDropQuestion";
import TrendQuestion from "./TrendQuestion";
import HotspotQuestion from "./HotspotQuestion";
import CaseStudyQuestion from "./CaseStudyQuestion";
import MedMathQuestion from "./MedMathQuestion";

export default function QuestionRenderer({
  question,
  isRevealed,
  selectedKey,
  onAnswered,
  onSelectKey,
}: {
  question: NclexQuestion;
  isRevealed: boolean;
  selectedKey: string | null;
  onAnswered: (result: QuestionAnswerResult) => void;
  onSelectKey: (key: string) => void;
}) {
  switch (question.type) {
    case "multiple-choice":
      return (
        <MultipleChoiceQuestion
          question={question}
          isRevealed={isRevealed}
          selectedLetter={selectedKey}
          onSelect={(letter, result) => {
            onSelectKey(letter);
            onAnswered(result);
          }}
        />
      );
    case "select-all":
      return <SelectAllQuestion question={question} isRevealed={isRevealed} onSubmit={onAnswered} />;
    case "bow-tie":
      return <BowTieQuestion question={question} isRevealed={isRevealed} onSubmit={onAnswered} />;
    case "cloze":
      return <ClozeQuestion question={question} isRevealed={isRevealed} onSubmit={onAnswered} />;
    case "drag-drop":
      return <DragDropQuestion question={question} isRevealed={isRevealed} onSubmit={onAnswered} />;
    case "trend":
      return (
        <TrendQuestion
          question={question}
          isRevealed={isRevealed}
          selectedLetter={selectedKey}
          onSelect={(letter, result) => {
            onSelectKey(letter);
            onAnswered(result);
          }}
        />
      );
    case "hotspot":
      return (
        <HotspotQuestion
          question={question}
          isRevealed={isRevealed}
          selectedId={selectedKey}
          onSelect={(id, result) => {
            onSelectKey(id);
            onAnswered(result);
          }}
        />
      );
    case "case-study":
      return <CaseStudyQuestion question={question} isRevealed={isRevealed} onSubmit={onAnswered} />;
    case "med_math":
      return <MedMathQuestion question={question} isRevealed={isRevealed} onSubmit={onAnswered} />;
    default:
      return null;
  }
}

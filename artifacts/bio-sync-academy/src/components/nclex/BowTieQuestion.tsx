import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import type { BowTiePart, BowTieQuestion as BowTieQ, QuestionAnswerResult } from "../../types/nclexQuestion";
import { optionClass, parseOption } from "./optionStyles";
import { api } from "../../lib/api";

function PartPicker({
  title,
  part,
  isRevealed,
  selected,
  onToggle,
  sectionCorrect,
  revealCorrectLetters,
}: {
  title: string;
  part: BowTiePart;
  isRevealed: boolean;
  selected: Set<string>;
  onToggle: (letter: string) => void;
  sectionCorrect?: boolean;
  /** Correct letters from the server grade response; used for reveal highlight
   *  since part.correct is stripped before delivery. */
  revealCorrectLetters?: string[];
}) {
  const options = part.options.map(parseOption);
  return (
    <div>
      <h4 className="text-white text-sm font-semibold mb-2 flex items-center gap-2">
        {title}{" "}
        <span className="text-[#8A9BB0] font-normal">(choose {part.pick})</span>
        {isRevealed && sectionCorrect !== undefined && (
          sectionCorrect
            ? <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
            : <XCircle className="w-4 h-4 text-red-500 shrink-0" />
        )}
      </h4>
      <div className="space-y-2">
        {options.map((opt) => {
          const isSelected = selected.has(opt.letter);
          // Use server-returned correct letters for reveal; part.correct is stripped.
          const isCorrectOpt = revealCorrectLetters ? revealCorrectLetters.includes(opt.letter) : false;
          let state: "idle" | "selected" | "correct" | "incorrect" | "muted" = isSelected ? "selected" : "idle";
          let Icon = null;
          if (isRevealed) {
            if (isCorrectOpt) {
              state = "correct";
              Icon = <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />;
            } else if (isSelected) {
              state = "incorrect";
              Icon = <XCircle className="w-4 h-4 text-red-500 shrink-0" />;
            } else {
              state = "muted";
            }
          }
          return (
            <button
              key={opt.letter}
              disabled={isRevealed}
              onClick={() => onToggle(opt.letter)}
              className={`w-full text-left p-3 rounded-lg border-2 transition-all flex items-center gap-3 text-sm ${optionClass(state)}`}
            >
              <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-[11px] font-bold shrink-0">
                {opt.letter}
              </span>
              <span className="flex-1 leading-snug">{opt.text}</span>
              {Icon}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function BowTieQuestion({
  question,
  isRevealed,
  onSubmit,
  gradeId,
}: {
  question: BowTieQ;
  isRevealed: boolean;
  onSubmit: (result: QuestionAnswerResult) => void;
  gradeId?: string;
}) {
  const [conditions, setConditions] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<Set<string>>(new Set());
  const [parameters, setParameters] = useState<Set<string>>(new Set());
  const [grading, setGrading] = useState(false);
  const [sectionResults, setSectionResults] = useState<{ conditions: boolean; action: boolean; parameters: boolean } | null>(null);
  // Stores the correct letters per part from the server grade response.
  // part.correct is stripped from the payload before delivery.
  const [revealParts, setRevealParts] = useState<{
    conditions: string[];
    action: string[];
    parameters: string[];
  } | null>(null);

  const makeToggle = (
    set: Set<string>,
    setter: (s: Set<string>) => void,
    pick: number
  ) => (letter: string) => {
    if (isRevealed || grading) return;
    if (set.has(letter)) {
      setter(new Set([...set].filter((l) => l !== letter)));
      return;
    }
    if (pick === 1) {
      setter(new Set([letter]));
      return;
    }
    if (set.size >= pick) return;
    setter(new Set([...set, letter]));
  };

  if (!question.bowTie || !question.bowTie.conditions || !question.bowTie.action || !question.bowTie.parameters) {
    throw new Error("BowTie question is missing required data fields.");
  }

  const { conditions: cCfg, action: aCfg, parameters: pCfg } = question.bowTie;
  const ready =
    conditions.size === cCfg.pick && action.size === aCfg.pick && parameters.size === pCfg.pick;

  const summarizePart = (part: BowTiePart, sel: Set<string> | string[]) =>
    part.options
      .map(parseOption)
      .filter((o) => (sel instanceof Set ? sel.has(o.letter) : sel.includes(o.letter)))
      .map((o) => `${o.letter}. ${o.text}`)
      .join("; ");

  const submit = async () => {
    if (!ready || grading) return;
    setGrading(true);
    try {
      const server = await api.nclex.gradeAnswer(gradeId ?? question.id, {
        conditions: [...conditions],
        action: [...action],
        parameters: [...parameters],
      });
      const correctAnswer = server.correctAnswer as {
        conditions: string[];
        action: string[];
        parameters: string[];
      } | undefined;
      if (correctAnswer) setRevealParts(correctAnswer);
      if (server.subResults && typeof server.subResults === "object") {
        const sr = server.subResults as unknown as { conditions: boolean; action: boolean; parameters: boolean };
        setSectionResults(sr);
      }
      const summary = [
        `At risk for: ${summarizePart(cCfg, conditions)}`,
        `Priority action: ${summarizePart(aCfg, action)}`,
        `Monitor: ${summarizePart(pCfg, parameters)}`,
      ].join(" · ");
      const correctSummary = server.correct || !correctAnswer
        ? undefined
        : [
            `At risk for: ${summarizePart(cCfg, correctAnswer.conditions)}`,
            `Priority action: ${summarizePart(aCfg, correctAnswer.action)}`,
            `Monitor: ${summarizePart(pCfg, correctAnswer.parameters)}`,
          ].join(" · ");
      onSubmit({ correct: server.correct, summary, correctSummary });
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-[#8A9BB0] text-xs italic">
        Complete all three sections of the bow-tie, then submit.
      </p>
      {isRevealed && sectionResults && (
        <div className="flex items-center gap-4 text-xs rounded-lg bg-[#0D1422] border border-[#1B2331] p-3">
          <span className="text-[#8A9BB0] font-semibold shrink-0">Section scores:</span>
          {[
            { label: "Conditions", ok: sectionResults.conditions },
            { label: "Action", ok: sectionResults.action },
            { label: "Parameters", ok: sectionResults.parameters },
          ].map(({ label, ok }) => (
            <span key={label} className={`flex items-center gap-1 font-semibold ${ok ? "text-green-400" : "text-red-400"}`}>
              {ok
                ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                : <XCircle className="w-3.5 h-3.5 shrink-0" />}
              {label}
            </span>
          ))}
        </div>
      )}
      <PartPicker
        title="Conditions the patient is at risk for"
        part={cCfg}
        isRevealed={isRevealed}
        selected={conditions}
        onToggle={makeToggle(conditions, setConditions, cCfg.pick)}
        sectionCorrect={sectionResults?.conditions}
        revealCorrectLetters={revealParts?.conditions}
      />
      <PartPicker
        title="Priority nursing action"
        part={aCfg}
        isRevealed={isRevealed}
        selected={action}
        onToggle={makeToggle(action, setAction, aCfg.pick)}
        sectionCorrect={sectionResults?.action}
        revealCorrectLetters={revealParts?.action}
      />
      <PartPicker
        title="Parameters to monitor"
        part={pCfg}
        isRevealed={isRevealed}
        selected={parameters}
        onToggle={makeToggle(parameters, setParameters, pCfg.pick)}
        sectionCorrect={sectionResults?.parameters}
        revealCorrectLetters={revealParts?.parameters}
      />
      {!isRevealed && (
        <button
          onClick={submit}
          disabled={!ready || grading}
          className="w-full bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-xl font-semibold text-sm transition-colors"
        >
          Submit Answer
        </button>
      )}
    </div>
  );
}

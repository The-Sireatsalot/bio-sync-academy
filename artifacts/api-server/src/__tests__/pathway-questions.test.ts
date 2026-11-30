import { describe, expect, it } from "vitest";
import {
  buildSourceBackedQuestions,
  selectDistinctPathwayQuestions,
  stripQuestionMetadata,
  validatePathwayQuestion,
  type ValidatedPathwayQuestion,
} from "../lib/pathwayQuestions";

const SOURCE = [
  "Beta blockers are medications that reduce heart rate and blood pressure.",
  "ACE inhibitors are medications that lower blood pressure by relaxing blood vessels.",
  "Diuretics are medications that increase urine output to reduce fluid volume.",
  "Calcium channel blockers are medications that relax vascular smooth muscle.",
].join(" ");

const DIRECT_PREDICATE_SOURCE = [
  "Metoprolol lowers heart rate.",
  "Furosemide increases urine output.",
  "Amlodipine relaxes vascular smooth muscle.",
  "Lisinopril lowers blood pressure.",
].join(" ");

const VALID_CANDIDATE = {
  title: "Medication Safety",
  question: "A nurse is reviewing a patient's beta blocker prescription. Which effect is most consistent with the source material?",
  options: [
    "Beta blockers reduce heart rate and blood pressure.",
    "ACE inhibitors increase urine output to reduce fluid volume.",
    "Diuretics relax vascular smooth muscle.",
    "Calcium channel blockers raise heart rate.",
  ],
  correct: 0,
  explanation: "The source states beta blockers reduce heart rate and blood pressure. This directly supports the correct option. The other options refer to different source facts.",
  sourceAnchors: ["Beta blockers", "heart rate"],
};

describe("pathway question contract", () => {
  it("accepts a complete, source-grounded clinical question", () => {
    const result = validatePathwayQuestion(VALID_CANDIDATE, SOURCE, "Cardiac Medications");

    expect(result.valid).toBe(true);
    expect(result.question?.options).toHaveLength(4);
    expect(result.question?.correct).toBe(0);
    expect(result.question?.sourceAnchors).toEqual(["Beta blockers", "heart rate"]);
  });

  it("rejects fragments, duplicate options, invalid indexes, and thin explanations", () => {
    const result = validatePathwayQuestion({
      ...VALID_CANDIDATE,
      question: "Beta blockers",
      options: ["Same option", "Same option", "All of the above", "OK"],
      correct: 4,
      explanation: "Correct.",
    }, SOURCE);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("question must be a complete interrogative sentence");
    expect(result.errors).toContain("answer options must be distinct");
    expect(result.errors).toContain("correct answer index is out of bounds");
    expect(result.errors).toContain("explanation is not meaningful");
  });

  it("rejects generic module-title and unsupported questions", () => {
    const generic = validatePathwayQuestion({
      ...VALID_CANDIDATE,
      question: "A nursing student reviewing Cardiac Medications should prioritize which action to ensure safe clinical practice?",
      sourceAnchors: ["Cardiac Medications"],
    }, SOURCE, "Cardiac Medications");
    const unsupported = validatePathwayQuestion({
      ...VALID_CANDIDATE,
      sourceAnchors: ["Lunar gravity"],
    }, SOURCE);

    expect(generic.valid).toBe(false);
    expect(generic.errors).toContain("generic or definition-only question");
    expect(unsupported.valid).toBe(false);
    expect(unsupported.errors).toContain("source anchor is not present in the source concepts");
  });

  it("rejects keyed answers that add unsupported clinical claims while distractors contain source words", () => {
    const result = validatePathwayQuestion({
      ...VALID_CANDIDATE,
      options: [
        "Beta blockers reduce heart rate and blood pressure and cause renal failure.",
        "Beta blockers reduce heart rate and blood pressure.",
        "ACE inhibitors increase urine output to reduce fluid volume.",
        "Calcium channel blockers raise heart rate.",
      ],
      correct: 0,
    }, SOURCE);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("correct answer adds an unsupported clinical assertion");

    const bleeding = validatePathwayQuestion({
      ...VALID_CANDIDATE,
      options: [
        "Beta blockers reduce heart rate and blood pressure and cause bleeding.",
        "Beta blockers reduce heart rate and blood pressure.",
        "ACE inhibitors increase urine output to reduce fluid volume.",
        "Calcium channel blockers raise heart rate.",
      ],
      correct: 0,
    }, SOURCE);
    expect(bleeding.valid).toBe(false);
    expect(bleeding.errors).toContain("correct answer adds an unsupported clinical assertion");
  });

  it("rejects relation swaps, polarity changes, and unsupported assertions in the question stem", () => {
    const relationSource = "Drug A lowers blood pressure, and Drug B lowers heart rate.";
    const relationCandidate = {
      question: "A nurse is reviewing Drug A. Which effect is supported by the source material?",
      options: [
        "Drug A lowers blood pressure.",
        "Drug B lowers heart rate.",
        "Drug A increases blood pressure.",
        "Drug B increases heart rate.",
      ],
      correct: 0,
      explanation: "The source states Drug A lowers blood pressure. This directly supports the correct option. The other options refer to different source facts.",
      sourceAnchors: ["Drug A"],
    };

    expect(validatePathwayQuestion(relationCandidate, relationSource).valid).toBe(true);

    const relationSwap = validatePathwayQuestion({
      ...relationCandidate,
      options: ["Drug A lowers heart rate.", ...relationCandidate.options.slice(1)],
      correct: 0,
      explanation: "The source states Drug A lowers heart rate. This directly supports the correct option. The other options refer to different source facts.",
    }, relationSource);
    expect(relationSwap.valid).toBe(false);
    expect(relationSwap.errors).toContain("correct answer does not preserve an anchored source claim");

    const compoundClaim = validatePathwayQuestion({
      ...relationCandidate,
      options: [
        "Drug A lowers blood pressure and Drug B lowers heart rate.",
        ...relationCandidate.options.slice(1),
      ],
      correct: 0,
      explanation: "The source states Drug A lowers blood pressure and Drug B lowers heart rate. This directly supports the correct option. The other options refer to different source facts.",
    }, relationSource);
    expect(compoundClaim.valid).toBe(false);
    expect(compoundClaim.errors).toContain("correct answer adds an unsupported clinical assertion");
    expect(compoundClaim.errors).toContain("explanation adds an unsupported clinical assertion");

    const coLocatedClaim = validatePathwayQuestion({
      ...relationCandidate,
      options: ["Drug B lowers heart rate.", ...relationCandidate.options.slice(1)],
      correct: 0,
      explanation: "The source states Drug B lowers heart rate. This directly supports the correct option. The other options refer to different source facts.",
    }, relationSource);
    expect(coLocatedClaim.valid).toBe(false);
    expect(coLocatedClaim.errors).toContain("correct answer does not preserve an anchored source claim");

    const mixedAnchors = validatePathwayQuestion({
      ...relationCandidate,
      options: ["Drug B lowers heart rate.", ...relationCandidate.options.slice(1)],
      correct: 0,
      explanation: "The source states Drug B lowers heart rate. This directly supports the correct option. The other options refer to different source facts.",
      sourceAnchors: ["Drug A", "heart rate"],
    }, relationSource);
    expect(mixedAnchors.valid).toBe(false);
    expect(mixedAnchors.errors).toContain("correct answer does not preserve an anchored source claim");

    const sameSubjectSource = "Drug A lowers blood pressure, and Drug A reduces heart rate.";
    const sameSubjectAnchors = validatePathwayQuestion({
      ...relationCandidate,
      options: ["Drug A lowers blood pressure.", ...relationCandidate.options.slice(1)],
      correct: 0,
      explanation: "The source states Drug A lowers blood pressure. This directly supports the correct option. The other options refer to different source facts.",
      sourceAnchors: ["Drug A", "heart rate"],
    }, sameSubjectSource);
    expect(sameSubjectAnchors.valid).toBe(false);
    expect(sameSubjectAnchors.errors).toContain("source anchors do not identify the same tested claim");

    const polaritySwap = validatePathwayQuestion({
      ...relationCandidate,
      options: ["Drug A does not lower blood pressure.", ...relationCandidate.options.slice(1)],
      correct: 0,
      explanation: "The source states Drug A does not lower blood pressure. This directly supports the correct option. The other options refer to different source facts.",
    }, relationSource);
    expect(polaritySwap.valid).toBe(false);
    expect(polaritySwap.errors).toContain("correct answer adds an unsupported clinical assertion");

    const unsupportedStem = validatePathwayQuestion({
      ...relationCandidate,
      question: "A nurse observes that Drug A lowers heart rate. Which effect is supported by the source material?",
    }, relationSource);
    expect(unsupportedStem.valid).toBe(false);
    expect(unsupportedStem.errors).toContain("question stem does not preserve an anchored source claim");
  });

  it("removes exact and near duplicates, caps modules at ten questions, and strips internal metadata", () => {
    const makeQuestion = (index: number): ValidatedPathwayQuestion => ({
      ...VALID_CANDIDATE,
      question: `A nurse is caring for patient cardiomed${index}. Which medication concept is most consistent with the source material?`,
      sourceAnchors: [`concept ${index}`],
      conceptKeys: [`concept-${index}`],
    });
    const first = makeQuestion(0);
    const paraphrase: ValidatedPathwayQuestion = {
      ...first,
      question: "A nurse caring for cardiomed0 asks which medication concept is consistent with the source material?",
    };
    const candidates = Array.from({ length: 11 }, (_, index) => makeQuestion(index));

    const selected = selectDistinctPathwayQuestions(candidates, 10);
    expect(selected).toHaveLength(10);
    expect(selectDistinctPathwayQuestions([first, { ...first }])).toHaveLength(1);
    expect(selectDistinctPathwayQuestions([first, paraphrase])).toHaveLength(1);
    expect(stripQuestionMetadata(selected[0])).not.toHaveProperty("sourceAnchors");
    expect(stripQuestionMetadata(selected[0])).not.toHaveProperty("conceptKeys");
  });
});

describe("source-backed fallback questions", () => {
  it("uses only defensible source facts and never pads a thin source with generic questions", () => {
    const questions = buildSourceBackedQuestions(SOURCE, "Cardiac Medications", 10);
    const thinQuestions = buildSourceBackedQuestions(
      "Beta blockers are medications that reduce heart rate and blood pressure.",
      "Cardiac Medications",
      10,
    );
    const directPredicateQuestions = buildSourceBackedQuestions(
      DIRECT_PREDICATE_SOURCE,
      "Medication Effects",
      10,
    );

    expect(questions.length).toBeGreaterThan(0);
    expect(questions.length).toBeLessThanOrEqual(10);
    questions.forEach(question => {
      expect(validatePathwayQuestion(question, SOURCE, "Cardiac Medications").valid).toBe(true);
      expect(question.options).toHaveLength(4);
    });
    expect(directPredicateQuestions.length).toBeGreaterThan(0);
    directPredicateQuestions.forEach(question => {
      expect(validatePathwayQuestion(question, DIRECT_PREDICATE_SOURCE, "Medication Effects").valid).toBe(true);
    });
    const fallbackText = [...questions, ...directPredicateQuestions]
      .flatMap(question => [question.question, ...question.options, question.explanation])
      .join(" ");
    expect(fallbackText).not.toMatch(/\b(reduce|lower|increase|relax)\s+\1\b/i);
    expect(fallbackText).not.toMatch(/\b(?:is|are)\s+(?:reduce|lower|increase|relax)\b/i);
    expect(directPredicateQuestions.flatMap(question => question.options))
      .toContain("Metoprolol lowers heart rate.");
    expect(questions.flatMap(question => question.options))
      .toContain("Beta blockers reduce heart rate and blood pressure.");
    expect(thinQuestions).toEqual([]);
  });
});